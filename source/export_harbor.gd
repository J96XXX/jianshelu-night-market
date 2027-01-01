extends SceneTree

const HARBOR_SCENE_PATH := "res://maps/harbor/harbor.tscn"

# Dummy rendering in headless Godot can return identity for every multimesh
# transform. Use the buffers serialized in SphereX's text scene directly.
var _buffers := {}
var _export_root: Node3D
var _used_names: Dictionary = {}

var _terrain: Array = []
var _boxes: Array = []
var _cylinders: Array = []
var _spawn_candidates: Array = []

var _found_geometry_root: bool = false
var _mesh_instances_exported: int = 0
var _multimesh_nodes_expanded: int = 0
var _multimesh_instances_exported: int = 0
var _multimesh_zero_scale_skipped: int = 0
var _concave_shapes_exported: int = 0
var _heightmap_shapes_exported: int = 0
var _other_shape_warnings: int = 0
var _area_shapes_skipped: int = 0
var _disabled_shapes_skipped: int = 0


func _initialize() -> void:
	var exit_code := _run()
	quit(exit_code)


func _run() -> int:
	var user_args := OS.get_cmdline_user_args()
	if user_args.is_empty() or user_args[0].strip_edges().is_empty():
		printerr("ERROR: Missing output directory argument. Usage: godot --headless --path <source> --script export_harbor.gd -- <output-directory>")
		return 1

	var output_dir := user_args[0].strip_edges()
	var dir_err := DirAccess.make_dir_recursive_absolute(output_dir)
	if dir_err != OK:
		printerr("ERROR: Failed to create output directory '%s' (err=%d)." % [output_dir, dir_err])
		return 1

	if not ResourceLoader.exists(HARBOR_SCENE_PATH):
		printerr("ERROR: Scene not found: %s" % HARBOR_SCENE_PATH)
		return 1

	var packed_scene := ResourceLoader.load(HARBOR_SCENE_PATH) as PackedScene
	if packed_scene == null:
		printerr("ERROR: Failed to load PackedScene: %s" % HARBOR_SCENE_PATH)
		return 1

	var scene_root := packed_scene.instantiate()
	if scene_root == null:
		printerr("ERROR: Failed to instantiate scene: %s" % HARBOR_SCENE_PATH)
		return 1

	var resource_id := ""
	for line in FileAccess.get_file_as_string(HARBOR_SCENE_PATH).split("\n"):
		if line.begins_with('[sub_resource type="MultiMesh"'):
			resource_id = line.get_slice('"', 3)
		elif not resource_id.is_empty() and line.begins_with("buffer = "):
			_buffers[resource_id] = str_to_var(line.trim_prefix("buffer = "))
			resource_id = ""
	_export_root = Node3D.new()
	_export_root.name = "Harbor"

	_traverse(scene_root, Transform3D.IDENTITY, true, false, false, false, false, "")

	if not _found_geometry_root:
		printerr("ERROR: No 'Geometry' node found in %s." % HARBOR_SCENE_PATH)
		_cleanup(scene_root)
		return 1

	var total_exported_meshes := _mesh_instances_exported + _multimesh_instances_exported
	if total_exported_meshes == 0:
		printerr("ERROR: No mesh instances were exported from Geometry descendants in %s." % HARBOR_SCENE_PATH)
		_cleanup(scene_root)
		return 1

	# Export harbor.glb via GLTFDocument (preserves mesh vertex colors / COLOR_0)
	var glb_path := output_dir.path_join("harbor.glb")
	var gltf_doc := GLTFDocument.new()
	var gltf_state := GLTFState.new()

	var append_err := gltf_doc.append_from_scene(_export_root, gltf_state)
	if append_err != OK:
		printerr("ERROR: GLTFDocument.append_from_scene failed (err=%d)." % append_err)
		_cleanup(scene_root)
		return 1

	var write_err := gltf_doc.write_to_filesystem(gltf_state, glb_path)
	if write_err != OK:
		printerr("ERROR: GLTFDocument.write_to_filesystem failed for '%s' (err=%d)." % [glb_path, write_err])
		_cleanup(scene_root)
		return 1

	# Resolve spawn position
	var spawn_pos := Vector3.ZERO
	var spawn_source := "<none>"
	if _spawn_candidates.is_empty():
		printerr("WARNING: No spawn node found in scene; defaulting spawn to [0, 0, 0].")
	else:
		_spawn_candidates.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
			return int(a["priority"]) < int(b["priority"])
		)
		spawn_pos = _spawn_candidates[0]["position"] as Vector3
		spawn_source = str(_spawn_candidates[0]["path"])

	# Export collision.json
	var collision_data := {
		"terrain": _terrain,
		"boxes": _boxes,
		"cylinders": _cylinders,
		"spawn": [spawn_pos.x, spawn_pos.y, spawn_pos.z],
	}

	var json_path := output_dir.path_join("collision.json")
	var json_file := FileAccess.open(json_path, FileAccess.WRITE)
	if json_file == null:
		printerr("ERROR: Failed to open '%s' for writing (err=%d)." % [json_path, FileAccess.get_open_error()])
		_cleanup(scene_root)
		return 1

	json_file.store_string(JSON.stringify(collision_data))
	json_file.close()

	# Summary counts
	@warning_ignore("integer_division")
	var terrain_triangles := _terrain.size() / 9
	print("=== Harbor Export Summary ===")
	print("GLB output:                  %s" % glb_path)
	print("Collision JSON output:       %s" % json_path)
	print("MeshInstance3D exported:     %d" % _mesh_instances_exported)
	print("MultiMeshInstance3D nodes:   %d (expanded to %d instances, %d zero-scale skipped)" % [
		_multimesh_nodes_expanded,
		_multimesh_instances_exported,
		_multimesh_zero_scale_skipped,
	])
	print("Total GLB mesh instances:    %d" % total_exported_meshes)
	print("Terrain triangles:           %d (%d floats; %d ConcavePolygon, %d HeightMap)" % [
		terrain_triangles,
		_terrain.size(),
		_concave_shapes_exported,
		_heightmap_shapes_exported,
	])
	print("Box colliders:               %d" % _boxes.size())
	print("Cylinder colliders:          %d" % _cylinders.size())
	print("Skipped colliders:           %d Area3D, %d disabled" % [_area_shapes_skipped, _disabled_shapes_skipped])
	print("Other shape warnings:        %d" % _other_shape_warnings)
	print("Spawn:                       [%.3f, %.3f, %.3f] (from %s)" % [
		spawn_pos.x, spawn_pos.y, spawn_pos.z, spawn_source
	])

	_cleanup(scene_root)
	return 0


func _cleanup(scene_root: Node) -> void:
	if _export_root != null:
		_export_root.free()
		_export_root = null
	if scene_root != null:
		scene_root.free()


func _traverse(
	node: Node,
	parent_xform: Transform3D,
	parent_visible: bool,
	in_geometry: bool,
	in_water: bool,
	in_spawn: bool,
	in_area: bool,
	rel_path: String
) -> void:
	var node_name := String(node.name)
	var lower_name := node_name.to_lower()

	var current_xform := parent_xform
	var current_visible := parent_visible
	if node is Node3D:
		var n3d := node as Node3D
		current_xform = n3d.transform if n3d.top_level else parent_xform * n3d.transform
		current_visible = parent_visible and n3d.visible

	var next_in_water := in_water or _is_water_node(lower_name)
	var next_in_spawn := in_spawn or _is_spawn_name(lower_name)
	var next_in_area := in_area or (node is Area3D)

	var next_in_geometry := in_geometry
	var next_rel_path := rel_path
	if not in_geometry and lower_name in ["geometry", "vegetation"]:
		_found_geometry_root = true
		next_in_geometry = true
		next_rel_path = ""
	elif in_geometry:
		next_rel_path = node_name if rel_path.is_empty() else "%s_%s" % [rel_path, node_name]

	# Detect spawn nodes anywhere in the scene
	if node is Node3D:
		_maybe_record_spawn(node, lower_name, current_xform.origin)

	# Visual mesh export: Geometry and Vegetation descendants, skipping Water, lights, environments, collision, spawn
	var is_visual_excluded := (
		next_in_water
		or next_in_spawn
		or node is Light3D
		or node is WorldEnvironment
		or node is Camera3D
		or node is ReflectionProbe
		or node is VoxelGI
		or node is LightmapGI
		or node is FogVolume
		or node is AudioStreamPlayer3D
	)

	if next_in_geometry and current_visible and not is_visual_excluded:
		if node is MeshInstance3D:
			_export_mesh_instance(node as MeshInstance3D, current_xform, next_rel_path)
		elif node is MultiMeshInstance3D:
			_export_multimesh_instance(node as MultiMeshInstance3D, current_xform, next_rel_path)

	# Collision extraction (skip Water and Area3D triggers)
	if node is CollisionShape3D:
		_extract_collision_shape(node as CollisionShape3D, current_xform, next_in_water, next_in_area)
	elif node is CollisionPolygon3D:
		if not next_in_water and not next_in_area and not (node as CollisionPolygon3D).disabled:
			_other_shape_warnings += 1
			printerr("WARNING: Unsupported CollisionPolygon3D at '%s'; skipped." % _node_debug_path(node))

	for child in node.get_children():
		_traverse(
			child,
			current_xform,
			current_visible,
			next_in_geometry,
			next_in_water,
			next_in_spawn,
			next_in_area,
			next_rel_path
		)


func _is_water_node(lower_name: String) -> bool:
	return (
		lower_name == "water"
		or lower_name == "watermesh"
		or lower_name == "waterplane"
		or lower_name == "watersurface"
		or lower_name == "waterbody"
		or lower_name.begins_with("water_")
		or lower_name.ends_with("_water")
	)


func _is_spawn_name(lower_name: String) -> bool:
	return lower_name.contains("spawn")


func _maybe_record_spawn(node: Node, lower_name: String, world_pos: Vector3) -> void:
	var in_spawn_group := (
		node.is_in_group(&"spawn")
		or node.is_in_group(&"spawns")
		or node.is_in_group(&"player_spawn")
	)
	var parent_is_spawn := node.get_parent() != null and _is_spawn_name(String(node.get_parent().name).to_lower())
	if not _is_spawn_name(lower_name) and not in_spawn_group and not parent_is_spawn:
		return

	# If this node is a container holding child spawn nodes, prefer its children
	var has_spawn_child := false
	for child in node.get_children():
		if child is Node3D and (_is_spawn_name(String(child.name).to_lower()) or child is Marker3D):
			has_spawn_child = true
			break
	if has_spawn_child:
		return

	var priority := 3
	if node is Marker3D:
		priority = 1
	elif lower_name in ["spawn", "playerspawn", "player_spawn", "spawnpoint", "spawn_point"]:
		priority = 2

	_spawn_candidates.append({
		"priority": priority,
		"position": world_pos,
		"path": _node_debug_path(node),
	})


func _export_mesh_instance(src: MeshInstance3D, world_xform: Transform3D, rel_path: String) -> void:
	if src.mesh == null:
		return

	var dst := MeshInstance3D.new()
	dst.name = _make_unique_name(rel_path if not rel_path.is_empty() else String(src.name))
	dst.mesh = src.mesh
	dst.transform = world_xform

	if src.material_override != null:
		dst.material_override = src.material_override

	var surf_count := src.mesh.get_surface_count()
	for s in range(surf_count):
		var override_mat := src.get_surface_override_material(s)
		if override_mat != null:
			dst.set_surface_override_material(s, override_mat)

	_export_root.add_child(dst)
	_mesh_instances_exported += 1


func _export_multimesh_instance(src: MultiMeshInstance3D, world_xform: Transform3D, rel_path: String) -> void:
	var mm := src.multimesh
	if mm == null or mm.mesh == null:
		return

	var count := mm.instance_count
	if mm.visible_instance_count >= 0:
		count = mini(count, mm.visible_instance_count)
	if count <= 0:
		return

	if mm.transform_format != MultiMesh.TRANSFORM_3D:
		printerr("WARNING: MultiMeshInstance3D '%s' does not use TRANSFORM_3D; skipped." % _node_debug_path(src))
		return

	_multimesh_nodes_expanded += 1
	var base_name := rel_path if not rel_path.is_empty() else String(src.name)
	var shared_mesh := mm.mesh

	var values: PackedFloat32Array = _buffers.get(mm.resource_path.get_slice("::", 1), PackedFloat32Array())
	if values.size() != 16 * count:
		printerr("Missing transform or color data: ", mm.resource_path)
		_found_geometry_root = false
		return
	for i in range(count):
		var j := i * 16
		var inst_xform := Transform3D(
			Vector3(values[j], values[j+4], values[j+8]),
			Vector3(values[j+1], values[j+5], values[j+9]),
			Vector3(values[j+2], values[j+6], values[j+10]),
			Vector3(values[j+3], values[j+7], values[j+11])
		)
		if (
			inst_xform.basis.x.length_squared() < 1e-12
			and inst_xform.basis.y.length_squared() < 1e-12
			and inst_xform.basis.z.length_squared() < 1e-12
		):
			_multimesh_zero_scale_skipped += 1
			continue

		var dst := MeshInstance3D.new()
		dst.name = _make_unique_name("%s_%d" % [base_name, i])
		dst.mesh = shared_mesh
		dst.transform = world_xform * inst_xform
		var mat := StandardMaterial3D.new()
		mat.vertex_color_use_as_albedo = true
		mat.albedo_color = Color(values[j+12], values[j+13], values[j+14], 1)
		dst.material_override = mat

		if src.material_override != null:
			dst.material_override = src.material_override

		_export_root.add_child(dst)
		_multimesh_instances_exported += 1


func _extract_collision_shape(
	cs: CollisionShape3D,
	world_xform: Transform3D,
	in_water: bool,
	in_area: bool
) -> void:
	if in_water:
		return
	if cs.disabled:
		_disabled_shapes_skipped += 1
		return
	if in_area:
		_area_shapes_skipped += 1
		return

	var shape := cs.shape
	if shape == null:
		_other_shape_warnings += 1
		printerr("WARNING: CollisionShape3D at '%s' has null shape; skipped." % _node_debug_path(cs))
		return

	if shape is ConcavePolygonShape3D:
		_extract_concave_polygon(shape as ConcavePolygonShape3D, world_xform)
		_concave_shapes_exported += 1
	elif shape is HeightMapShape3D:
		_extract_heightmap(shape as HeightMapShape3D, world_xform)
		_heightmap_shapes_exported += 1
	elif shape is BoxShape3D:
		_extract_box(shape as BoxShape3D, world_xform, cs)
	elif shape is CylinderShape3D:
		_extract_cylinder(shape as CylinderShape3D, world_xform, cs)
	else:
		_other_shape_warnings += 1
		printerr("WARNING: Unsupported collision shape '%s' at '%s'; skipped." % [
			shape.get_class(),
			_node_debug_path(cs),
		])


func _extract_concave_polygon(shape: ConcavePolygonShape3D, world_xform: Transform3D) -> void:
	var faces := shape.get_faces()
	var flip_winding := world_xform.basis.determinant() < 0.0
	@warning_ignore("integer_division")
	var tri_count := faces.size() / 3
	for t in range(tri_count):
		var base := t * 3
		var v0 := world_xform * faces[base]
		var v1 := world_xform * faces[base + (2 if flip_winding else 1)]
		var v2 := world_xform * faces[base + (1 if flip_winding else 2)]
		_append_triangle(v0, v1, v2)


func _extract_heightmap(shape: HeightMapShape3D, world_xform: Transform3D) -> void:
	var map_w := shape.map_width
	var map_d := shape.map_depth
	var data := shape.map_data
	if map_w < 2 or map_d < 2 or data.size() < map_w * map_d:
		printerr("WARNING: HeightMapShape3D has invalid dimensions (%dx%d, data=%d); skipped." % [
			map_w, map_d, data.size()
		])
		return

	var half_w := float(map_w - 1) * 0.5
	var half_d := float(map_d - 1) * 0.5
	var flip_winding := world_xform.basis.determinant() < 0.0

	for iz in range(map_d - 1):
		var z0 := float(iz) - half_d
		var z1 := float(iz + 1) - half_d
		var row0 := iz * map_w
		var row1 := (iz + 1) * map_w
		for ix in range(map_w - 1):
			var x0 := float(ix) - half_w
			var x1 := float(ix + 1) - half_w

			var v00 := world_xform * Vector3(x0, data[row0 + ix], z0)
			var v10 := world_xform * Vector3(x1, data[row0 + ix + 1], z0)
			var v01 := world_xform * Vector3(x0, data[row1 + ix], z1)
			var v11 := world_xform * Vector3(x1, data[row1 + ix + 1], z1)

			if flip_winding:
				_append_triangle(v00, v11, v01)
				_append_triangle(v00, v10, v11)
			else:
				_append_triangle(v00, v01, v11)
				_append_triangle(v00, v11, v10)


func _append_triangle(v0: Vector3, v1: Vector3, v2: Vector3) -> void:
	_terrain.append(v0.x)
	_terrain.append(v0.y)
	_terrain.append(v0.z)
	_terrain.append(v1.x)
	_terrain.append(v1.y)
	_terrain.append(v1.z)
	_terrain.append(v2.x)
	_terrain.append(v2.y)
	_terrain.append(v2.z)


func _extract_box(shape: BoxShape3D, world_xform: Transform3D, cs: CollisionShape3D) -> void:
	var scale := world_xform.basis.get_scale()
	var width := shape.size.x * absf(scale.x)
	var height := shape.size.y * absf(scale.y)
	var depth := shape.size.z * absf(scale.z)

	var ortho := _safe_orthonormal_basis(world_xform.basis)
	var euler := ortho.get_euler(EULER_ORDER_YXZ)
	if absf(euler.x) > 0.05 or absf(euler.z) > 0.05:
		printerr("WARNING: BoxShape3D at '%s' has non-zero pitch/roll (%.2f, %.2f rad); exporting yaw only." % [
			_node_debug_path(cs), euler.x, euler.z
		])

	var c := world_xform.origin
	_boxes.append([c.x, c.y, c.z, width, height, depth, euler.y])


func _extract_cylinder(shape: CylinderShape3D, world_xform: Transform3D, cs: CollisionShape3D) -> void:
	var scale := world_xform.basis.get_scale()
	var sx := absf(scale.x)
	var sy := absf(scale.y)
	var sz := absf(scale.z)
	if absf(sx - sz) > 0.01:
		printerr("WARNING: CylinderShape3D at '%s' has non-uniform XZ scale (%.3f, %.3f); using max." % [
			_node_debug_path(cs), sx, sz
		])

	var ortho := _safe_orthonormal_basis(world_xform.basis)
	if absf(ortho.y.dot(Vector3.UP)) < 0.99:
		printerr("WARNING: CylinderShape3D at '%s' is tilted from world Y axis; exporting upright." % _node_debug_path(cs))

	var radius := shape.radius * maxf(sx, sz)
	var height := shape.height * sy
	var c := world_xform.origin
	_cylinders.append([c.x, c.y, c.z, radius, height])


func _safe_orthonormal_basis(b: Basis) -> Basis:
	var nb := b
	if nb.determinant() < 0.0:
		nb.x = -nb.x
	return nb.orthonormalized()


func _make_unique_name(raw_name: String) -> String:
	var clean := raw_name.replace("/", "_").replace(":", "_").replace(".", "_").validate_node_name()
	if clean.is_empty():
		clean = "Mesh"
	if not _used_names.has(clean):
		_used_names[clean] = 1
		return clean
	var idx: int = int(_used_names[clean]) + 1
	while _used_names.has("%s_%d" % [clean, idx]):
		idx += 1
	_used_names[clean] = idx
	var unique := "%s_%d" % [clean, idx]
	_used_names[unique] = 1
	return unique


func _node_debug_path(node: Node) -> String:
	var parts: PackedStringArray = []
	var cur := node
	while cur != null:
		parts.append(String(cur.name))
		cur = cur.get_parent()
	parts.reverse()
	return "/".join(parts)
