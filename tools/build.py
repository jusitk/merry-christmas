#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Concatenate parts/*.js (in name order) into assets/js/app.js and syntax-check with node."""
import subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
parts = sorted((ROOT / 'parts').glob('*.js'))
out = ROOT / 'assets' / 'js' / 'app.js'
out.parent.mkdir(parents=True, exist_ok=True)
code = '\n'.join(p.read_text(encoding='utf-8') for p in parts)
out.write_text(code, encoding='utf-8', newline='\n')
print('PARTS', [p.name for p in parts])
print('WROTE', out, out.stat().st_size, 'bytes')
r = subprocess.run(['node', '--check', str(out)], capture_output=True, text=True, encoding='utf-8', errors='replace')
if r.returncode:
    print(r.stdout)
    print(r.stderr)
    sys.exit(r.returncode)
print('SYNTAX OK')
