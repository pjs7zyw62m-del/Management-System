#!/usr/bin/env python3
"""Prepare a separate, unofficial Gecko source build for local development.
Does not download, build, sign or distribute Firefox; run from MozillaBuild after bootstrap.
"""
import argparse
import pathlib
import re
import shutil
import subprocess

p = argparse.ArgumentParser()
p.add_argument("source", type=pathlib.Path, help="Separate Mozilla Firefox source checkout")
a = p.parse_args()
root = a.source.resolve()
upstream = root / "browser/branding/unofficial"
dest = root / "browser/branding/blackcell"
config = root / "mozconfig.blackcell"
if not (root / "mach").is_file() or not upstream.is_dir():
    p.error("Expected a bootstrapped Firefox source checkout")
if dest.exists() or config.exists():
    p.error("Existing BLACKCELL files found; refusing to overwrite")
revision = subprocess.check_output(["git", "-C", str(root), "rev-parse", "HEAD"], text=True).strip()
shutil.copytree(upstream, dest)
try:
    for file, pattern, replacement in [
        ("configure.sh", r"^MOZ_APP_DISPLAYNAME=.*$", 'MOZ_APP_DISPLAYNAME="BLACKCELL Browser"'),
        ("locales/en-US/brand.ftl", r"^(-brand-(?:shorter-name|short-name|shortcut-name|full-name|product-name))\s*=.*$", r"\1 = BLACKCELL Browser"),
        ("locales/en-US/brand.ftl", r"^-vendor-short-name\s*=.*$", "-vendor-short-name = BLACKCELL"),
        ("locales/en-US/brand.properties", r"^(brand(?:ShorterName|ShortName|FullName))=.*$", r"\1=BLACKCELL Browser"),
    ]:
        target = dest / file
        data, count = re.subn(pattern, replacement, target.read_text(encoding="utf-8"), flags=re.M)
        if not count:
            raise RuntimeError("Upstream layout changed: " + file)
        target.write_text(data, encoding="utf-8")
    config.write_text("ac_add_options --enable-artifact-builds\nac_add_options --with-branding=browser/branding/blackcell\nmk_add_options MOZ_OBJDIR=@TOPSRCDIR@/obj-blackcell\n", encoding="utf-8")
except Exception:
    shutil.rmtree(dest)
    if config.exists():
        config.unlink()
    raise
print("Prepared local branding development overlay for upstream revision", revision)
print('In MozillaBuild shell, cd to the source checkout and run:')
print('  MOZCONFIG="$PWD/mozconfig.blackcell" ./mach build')
print('  MOZCONFIG="$PWD/mozconfig.blackcell" ./mach run')
print("This is not release branding: inherited artwork, extension integration and packaging remain to be completed.")
