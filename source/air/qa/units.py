"""Run all game unit suites in isolated, heap-limited Node processes."""
from pathlib import Path
import os, re, resource, subprocess, sys

resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
base = Path('.mecha')
out = Path('outputs/mecha-slim/qa')
out.mkdir(parents=True, exist_ok=True)
env = dict(os.environ, GOMAXPROCS='1', GOMEMLIMIT='48MiB',
           ULTIMATE12_FILE=str(base/'game.html'), CROWD_CANDIDATE=str(base/'game.html'),
           CONTROL_CHECK=str(base/'game-check.html'), NO_COLOR='1')
for key in ('ULTIMATE12_FILE', 'CONTROL_CHECK'):
    if not Path(env[key]).is_file():
        sys.exit('Build both pages first with node build.cjs --mecha --both')

# The two in-process network suites use node:test despite their older names.
suites = sorted([*Path('.').glob('*_test.mjs'), *Path('air').rglob('*_test.mjs'),
                 Path('room_latency_check.mjs'), Path('room_pressure_check.mjs')])
peak_hook = 'data:text/javascript,process.on("exit",()=>console.log("peakKiB",process.resourceUsage().maxRSS))'

def run(file):
    heap = {'interaction_test.mjs': 224, 'release_test.mjs': 176}.get(file.name, 144)
    result = subprocess.run(['node', '--import', peak_hook, f'--max-old-space-size={heap}',
                             '--max-semi-space-size=2', str(file)], env=env,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors='replace')
    log = result.stdout
    counts = {name: int(n) for name, n in re.findall(r'^ℹ (\w+) (\d+)$', log, re.M)}
    passed = counts.get('pass', 0)
    total = counts.get('tests', 0)
    failed = counts.get('fail', 0) + counts.get('cancelled', 0)
    skipped = counts.get('skipped', 0) + counts.get('todo', 0)
    if file.name == 'fishing_rules_test.mjs':
        custom = re.search(r'^(\d+)/(\d+) tests passed', log, re.M)
        if custom:
            passed, total = map(int, custom.groups())
            failed = total - passed
    peak = re.search(r'^peakKiB (\d+)', log, re.M)
    ok = (result.returncode == 0 and passed == total and passed > 0 and failed == skipped == 0)
    if not ok:
        print(log[-3500:], file=sys.stderr)
    return ('PASS' if ok else 'FAIL', passed, failed, skipped, int(peak[1]) if peak else 0)

errors = passed = 0
with (out/'units.tsv').open('w') as report:
    print('suite', 'status', 'passed', 'failed', 'skipped', 'peak_KiB', sep='\t', file=report)
    for file in suites:
        row = run(file)
        print(file, *row, sep='\t', file=report, flush=True)
        errors += row[0] != 'PASS'
        passed += row[1]
        print(file, *row, flush=True)
print(f'{len(suites)} suites, {passed} tests passed, {errors} incomplete or failed suites')
sys.exit(bool(errors))
