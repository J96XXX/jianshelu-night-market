"""Bake glTF 2.0 skeletal animations into compact world-space joint trajectories.

Loads AnimationLibrary_Godot_Standard.gltf (and its adjacent .bin buffer) from
the script directory, evaluates channel keyframes with STEP/LINEAR (SLERP for
rotations) interpolation, runs recursive parent-to-world 4x4 forward kinematics,
and exports motion.json sampled evenly at 30 FPS including endpoints.
"""

from __future__ import annotations

import base64
import json
from pathlib import Path
from typing import Any
from urllib.parse import unquote

import numpy as np
from scipy.spatial.transform import Rotation, Slerp

GLTF_FILENAME = "AnimationLibrary_Godot_Standard.gltf"
OUTPUT_FILENAME = "motion.json"
SAMPLE_FPS = 30.0
ROUND_DECIMALS = 5

TARGET_ANIMATIONS: list[str] = [
    "Idle_Loop",
    "Idle_Talking_Loop",
    "Walk_Loop",
    "Jog_Fwd_Loop",
    "Sprint_Loop",
    "Punch_Jab",
    "Punch_Cross",
    "Hit_Chest",
    "Hit_Head",
    "Interact",
    "Dance_Loop",
    "Walk_Formal_Loop",
    "Sitting_Idle_Loop",
    "Sitting_Talking_Loop",
]

JOINT_PREFIX = "DEF-"
TARGET_JOINTS: list[str] = [
    f"{JOINT_PREFIX}{name}"
    for name in (
        "hips",
        "spine.003",
        "neck",
        "head",
        "upper_arm.L",
        "forearm.L",
        "hand.L",
        "upper_arm.R",
        "forearm.R",
        "hand.R",
        "thigh.L",
        "shin.L",
        "foot.L",
        "toe.L",
        "thigh.R",
        "shin.R",
        "foot.R",
        "toe.R",
    )
]

COMPONENT_DTYPES: dict[int, np.dtype[Any]] = {
    5120: np.dtype("<i1"),
    5121: np.dtype("<u1"),
    5122: np.dtype("<i2"),
    5123: np.dtype("<u2"),
    5125: np.dtype("<u4"),
    5126: np.dtype("<f4"),
}

TYPE_COUNTS: dict[str, int] = {
    "SCALAR": 1,
    "VEC2": 2,
    "VEC3": 3,
    "VEC4": 4,
    "MAT2": 4,
    "MAT3": 9,
    "MAT4": 16,
}


def load_buffers(gltf: dict[str, Any], base_dir: Path) -> list[bytes]:
    """Load all glTF buffer payloads from adjacent files or data URIs."""
    buffers: list[bytes] = []
    for idx, buf in enumerate(gltf.get("buffers", [])):
        uri = buf.get("uri")
        if not uri:
            raise ValueError(f"Buffer {idx} is missing a URI.")
        if uri.startswith("data:"):
            _, encoded = uri.split(",", 1)
            raw = base64.b64decode(encoded)
        else:
            buf_path = base_dir / unquote(uri)
            raw = buf_path.read_bytes()
        buffers.append(raw)
    return buffers


def read_accessor(
    gltf: dict[str, Any],
    buffers: list[bytes],
    accessor_index: int,
) -> np.ndarray:
    """Decode a glTF accessor into a float64 numpy array honoring byteOffset/stride."""
    accessor = gltf["accessors"][accessor_index]
    component_type = accessor["componentType"]
    if component_type not in COMPONENT_DTYPES:
        raise ValueError(f"Unsupported accessor componentType: {component_type}")

    dtype = COMPONENT_DTYPES[component_type]
    accessor_type = accessor["type"]
    if accessor_type not in TYPE_COUNTS:
        raise ValueError(f"Unsupported accessor type: {accessor_type}")

    num_components = TYPE_COUNTS[accessor_type]
    count = int(accessor["count"])

    if "bufferView" not in accessor:
        shape = (count,) if num_components == 1 else (count, num_components)
        return np.zeros(shape, dtype=np.float64)

    bv = gltf["bufferViews"][accessor["bufferView"]]
    buf_bytes = buffers[bv["buffer"]]
    byte_offset = int(bv.get("byteOffset", 0)) + int(accessor.get("byteOffset", 0))
    elem_bytes = dtype.itemsize * num_components
    byte_stride = int(bv.get("byteStride", 0)) or elem_bytes

    if count == 0:
        shape = (0,) if num_components == 1 else (0, num_components)
        return np.empty(shape, dtype=np.float64)

    if byte_stride == elem_bytes:
        arr = np.frombuffer(
            buf_bytes,
            dtype=dtype,
            count=count * num_components,
            offset=byte_offset,
        )
        if num_components > 1:
            arr = arr.reshape((count, num_components))
    else:
        raw_u8 = np.frombuffer(buf_bytes, dtype=np.uint8, offset=byte_offset)
        rows = np.lib.stride_tricks.as_strided(
            raw_u8,
            shape=(count, elem_bytes),
            strides=(byte_stride, 1),
        )
        arr = np.ascontiguousarray(rows).view(dtype)
        if num_components == 1:
            arr = arr.reshape((count,))
        else:
            arr = arr.reshape((count, num_components))

    return arr.astype(np.float64, copy=False)


def normalize_quat(q: np.ndarray) -> np.ndarray:
    """Return unit quaternion in [x, y, z, w] order, defaulting to identity."""
    norm = float(np.linalg.norm(q))
    if norm <= 1e-12:
        return np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float64)
    return q / norm


def normalize_quats(quats: np.ndarray) -> np.ndarray:
    """Normalize an (N, 4) array of [x, y, z, w] quaternions."""
    norms = np.linalg.norm(quats, axis=-1, keepdims=True)
    safe = np.where(norms > 1e-12, norms, 1.0)
    out = quats / safe
    zero_mask = (norms[:, 0] <= 1e-12)
    if np.any(zero_mask):
        out[zero_mask] = np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float64)
    return out


def trs_to_matrix(
    translation: np.ndarray,
    rotation: np.ndarray,
    scale: np.ndarray,
) -> np.ndarray:
    """Compose local 4x4 transform matrix M = T @ R @ S."""
    rot_mat = Rotation.from_quat(normalize_quat(rotation)).as_matrix()
    mat = np.eye(4, dtype=np.float64)
    mat[:3, :3] = rot_mat * scale[np.newaxis, :]
    mat[:3, 3] = translation
    return mat


def evaluate_channel(
    times: np.ndarray,
    values: np.ndarray,
    interpolation: str,
    path: str,
    sample_times: np.ndarray,
) -> np.ndarray:
    """Evaluate a glTF animation channel at all sample_times."""
    num_keys = len(times)
    num_samples = len(sample_times)

    if interpolation == "CUBICSPLINE":
        values = values.reshape((num_keys, 3, -1))
        if num_keys == 1:
            out = np.repeat(values[0:1, 1, :], num_samples, axis=0)
            return normalize_quats(out) if path == "rotation" else out
        result = np.empty((num_samples, values.shape[2]), dtype=np.float64)
        for s_idx, t in enumerate(sample_times):
            if t <= times[0]:
                v = values[0, 1]
            elif t >= times[-1]:
                v = values[-1, 1]
            else:
                i = int(np.searchsorted(times, t, side="right")) - 1
                i = max(0, min(i, num_keys - 2))
                dt = times[i + 1] - times[i]
                if dt <= 0.0:
                    v = values[i, 1]
                else:
                    u = (t - times[i]) / dt
                    u2 = u * u
                    u3 = u2 * u
                    h00 = 2.0 * u3 - 3.0 * u2 + 1.0
                    h10 = u3 - 2.0 * u2 + u
                    h01 = -2.0 * u3 + 3.0 * u2
                    h11 = u3 - u2
                    v = (
                        h00 * values[i, 1]
                        + h10 * dt * values[i, 2]
                        + h01 * values[i + 1, 1]
                        + h11 * dt * values[i + 1, 0]
                    )
            result[s_idx] = normalize_quat(v) if path == "rotation" else v
        return result

    if num_keys == 1:
        v0 = normalize_quat(values[0]) if path == "rotation" else values[0]
        return np.repeat(v0[np.newaxis, :], num_samples, axis=0)

    if interpolation == "STEP":
        indices = np.searchsorted(times, sample_times, side="right") - 1
        indices = np.clip(indices, 0, num_keys - 1)
        out = values[indices]
        return normalize_quats(out) if path == "rotation" else out

    if interpolation != "LINEAR":
        raise ValueError(f"Unsupported interpolation mode: {interpolation}")

    if path == "rotation":
        quats = normalize_quats(values)
        if np.all(np.diff(times) > 0.0):
            slerp = Slerp(times, Rotation.from_quat(quats))
            clamped = np.clip(sample_times, times[0], times[-1])
            return slerp(clamped).as_quat()

        result = np.empty((num_samples, 4), dtype=np.float64)
        for s_idx, t in enumerate(sample_times):
            if t <= times[0]:
                result[s_idx] = quats[0]
            elif t >= times[-1]:
                result[s_idx] = quats[-1]
            else:
                i = int(np.searchsorted(times, t, side="right")) - 1
                i = max(0, min(i, num_keys - 2))
                dt = times[i + 1] - times[i]
                if dt <= 0.0:
                    result[s_idx] = quats[i]
                else:
                    alpha = (t - times[i]) / dt
                    seg = Slerp([0.0, 1.0], Rotation.from_quat([quats[i], quats[i + 1]]))
                    result[s_idx] = seg([alpha]).as_quat()[0]
        return result

    # LINEAR for translation / scale (VEC3)
    result = np.empty((num_samples, values.shape[1]), dtype=np.float64)
    for c in range(values.shape[1]):
        result[:, c] = np.interp(sample_times, times, values[:, c])
    return result


def compute_world_matrices(
    children_map: list[list[int]],
    root_indices: list[int],
    local_matrices: list[np.ndarray],
) -> list[np.ndarray]:
    """Recursively propagate parent-to-world 4x4 matrices for all nodes."""
    world_matrices: list[np.ndarray] = [
        np.eye(4, dtype=np.float64) for _ in range(len(local_matrices))
    ]
    identity = np.eye(4, dtype=np.float64)

    def dfs(node_idx: int, parent_world: np.ndarray) -> None:
        world = parent_world @ local_matrices[node_idx]
        world_matrices[node_idx] = world
        for child_idx in children_map[node_idx]:
            dfs(child_idx, world)

    for root_idx in root_indices:
        dfs(root_idx, identity)

    return world_matrices


def round_coord(value: float) -> float:
    """Round a coordinate to ROUND_DECIMALS and normalize -0.0 to 0.0."""
    rounded = round(float(value), ROUND_DECIMALS)
    return 0.0 if rounded == 0.0 else rounded


def bake_motion(gltf_path: Path, output_path: Path) -> dict[str, Any]:
    """Load glTF animations and export sampled world-space joint positions."""
    gltf = json.loads(gltf_path.read_text(encoding="utf-8"))
    buffers = load_buffers(gltf, gltf_path.parent)

    nodes = gltf.get("nodes", [])
    num_nodes = len(nodes)

    node_name_to_idx: dict[str, int] = {}
    children_map: list[list[int]] = [[] for _ in range(num_nodes)]
    has_parent = [False] * num_nodes

    rest_t: list[np.ndarray] = []
    rest_r: list[np.ndarray] = []
    rest_s: list[np.ndarray] = []
    rest_mat_override: list[np.ndarray | None] = []

    for idx, node in enumerate(nodes):
        name = node.get("name")
        if name is not None and name not in node_name_to_idx:
            node_name_to_idx[name] = idx

        children = [int(c) for c in node.get("children", [])]
        children_map[idx] = children
        for c in children:
            has_parent[c] = True

        if "matrix" in node and not any(
            k in node for k in ("translation", "rotation", "scale")
        ):
            mat = np.asarray(node["matrix"], dtype=np.float64).reshape((4, 4), order="F")
            rest_mat_override.append(mat)
            rest_t.append(mat[:3, 3].copy())
            rest_r.append(np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float64))
            rest_s.append(np.array([1.0, 1.0, 1.0], dtype=np.float64))
        else:
            rest_mat_override.append(None)
            rest_t.append(
                np.asarray(node.get("translation", [0.0, 0.0, 0.0]), dtype=np.float64)
            )
            rest_r.append(
                normalize_quat(
                    np.asarray(
                        node.get("rotation", [0.0, 0.0, 0.0, 1.0]), dtype=np.float64
                    )
                )
            )
            rest_s.append(
                np.asarray(node.get("scale", [1.0, 1.0, 1.0]), dtype=np.float64)
            )

    root_indices = [idx for idx, p in enumerate(has_parent) if not p]

    missing_joints = [j for j in TARGET_JOINTS if j not in node_name_to_idx]
    if missing_joints:
        raise KeyError(f"Missing required joint nodes in glTF: {missing_joints}")
    target_joint_indices = [node_name_to_idx[j] for j in TARGET_JOINTS]

    rest_local_matrices = [
        rest_mat_override[i]
        if rest_mat_override[i] is not None
        else trs_to_matrix(rest_t[i], rest_r[i], rest_s[i])
        for i in range(num_nodes)
    ]

    animations_by_name: dict[str, dict[str, Any]] = {
        anim["name"]: anim
        for anim in gltf.get("animations", [])
        if "name" in anim
    }
    missing_anims = [a for a in TARGET_ANIMATIONS if a not in animations_by_name]
    if missing_anims:
        raise KeyError(f"Missing required animations in glTF: {missing_anims}")

    accessor_cache: dict[int, np.ndarray] = {}

    def get_accessor(acc_idx: int) -> np.ndarray:
        if acc_idx not in accessor_cache:
            accessor_cache[acc_idx] = read_accessor(gltf, buffers, acc_idx)
        return accessor_cache[acc_idx]

    result: dict[str, Any] = {}

    for anim_name in TARGET_ANIMATIONS:
        anim = animations_by_name[anim_name]
        samplers = anim.get("samplers", [])
        channels = anim.get("channels", [])

        channel_specs: list[tuple[int, str, np.ndarray, np.ndarray, str]] = []
        duration = 0.0

        for ch in channels:
            target = ch.get("target", {})
            node_idx = target.get("node")
            path = target.get("path")
            if node_idx is None or path not in ("translation", "rotation", "scale"):
                continue

            sampler = samplers[ch["sampler"]]
            times = get_accessor(sampler["input"])
            values = get_accessor(sampler["output"])
            interp = sampler.get("interpolation", "LINEAR")

            if len(times) > 0:
                duration = max(duration, float(np.max(times)))

            channel_specs.append((int(node_idx), path, times, values, interp))

        if duration > 0.0:
            num_intervals = max(1, int(round(duration * SAMPLE_FPS)))
            sample_times = np.linspace(0.0, duration, num_intervals + 1)
        else:
            sample_times = np.array([0.0], dtype=np.float64)

        num_frames = len(sample_times)

        # Pre-evaluate all animated channels across all frames.
        animated_t: dict[int, np.ndarray] = {}
        animated_r: dict[int, np.ndarray] = {}
        animated_s: dict[int, np.ndarray] = {}
        animated_nodes: set[int] = set()

        for node_idx, path, times, values, interp in channel_specs:
            evaluated = evaluate_channel(times, values, interp, path, sample_times)
            animated_nodes.add(node_idx)
            if path == "translation":
                animated_t[node_idx] = evaluated
            elif path == "rotation":
                animated_r[node_idx] = evaluated
            elif path == "scale":
                animated_s[node_idx] = evaluated

        frames: list[list[float]] = []

        for f_idx in range(num_frames):
            local_matrices = list(rest_local_matrices)
            for node_idx in animated_nodes:
                t = animated_t[node_idx][f_idx] if node_idx in animated_t else rest_t[node_idx]
                r = animated_r[node_idx][f_idx] if node_idx in animated_r else rest_r[node_idx]
                s = animated_s[node_idx][f_idx] if node_idx in animated_s else rest_s[node_idx]
                local_matrices[node_idx] = trs_to_matrix(t, r, s)

            world_matrices = compute_world_matrices(
                children_map, root_indices, local_matrices
            )

            frame_coords: list[float] = []
            for j_idx in target_joint_indices:
                pos = world_matrices[j_idx][:3, 3]
                frame_coords.append(round_coord(pos[0]))
                frame_coords.append(round_coord(pos[1]))
                frame_coords.append(round_coord(pos[2]))
            frames.append(frame_coords)

        result[anim_name] = {
            "duration": round(float(duration), 6),
            "frames": frames,
        }

    output_path.write_text(
        json.dumps(result, separators=(",", ":")),
        encoding="utf-8",
    )
    return result


def main() -> None:
    script_dir = Path(__file__).resolve().parent
    gltf_path = script_dir.parent / "resources" / GLTF_FILENAME
    output_path = script_dir / OUTPUT_FILENAME
    baked = bake_motion(gltf_path, output_path)
    total_frames = sum(len(entry["frames"]) for entry in baked.values())
    print(
        f"Exported {len(baked)} animations ({total_frames} total frames) to {output_path}"
    )


if __name__ == "__main__":
    main()
