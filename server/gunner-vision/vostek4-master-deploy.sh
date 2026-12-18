#!/usr/bin/env bash
# BLACKCELL VOSTEK 4.0 — revised guarded self-contained installer.
set -Eeuo pipefail
umask 077
exec python3 - "$@" <<'BLACKCELL_VOSTEK4_INSTALLER'
import argparse
import base64
import datetime as dt
import fcntl
import gzip
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile

# Exact reviewed source (GitHub PR #354, commit d16850120e4a32242b5d38234776dae7916a0437).
SOURCE_COMMIT = "d16850120e4a32242b5d38234776dae7916a0437"
# Embedded original integration anchor and new workspace from the reviewed branch.
OLD_BLOCK = "const vostek=createVostekWorkspace({shadow:sh,alive:usable,userId,journal:vostekJournal,saveKnowledgePhoto,readKnowledgePhoto,listKnowledgePhotos:()=>connected&&catalogComplete?[...knowledgePhotos,...records].filter(r=>r.hash&&!r.adult&&r.type.startsWith('image/')).map(r=>({hash:r.hash,name:r.name,isolated:knowledgePhotos.includes(r),inbox:r.inbox})):[],isolateKnowledgePhoto,getIntakeCount:()=>connected&&catalogComplete?records.filter(r=>r.inbox).length:null,onVisibility:value=>{vostekVisible=value;if(!usable())return;const scroll=shellEl().scrollTop;tacticalChat?.sync();thumbGeneration++;jobs=[];observer?.disconnect();cache.clear();if(value){warRoom.stop();$('directory').replaceChildren();$('dominionCountries').replaceChildren()}else{renderDirectory();shellEl().scrollTop=scroll}}});\nconst trainingCenter=mountUniformServerTrainingCenter({shadow:sh,embeddedHost:vostek.host,userId,client,drive,getRecords:()=>records,canStart:()=>!userPreview()&&usable()&&!busy&&!loading,canTrain:()=>!userPreview()&&usable()&&!busy,archiveReady:()=>connected&&catalogComplete,alive:usable,setBusy:value=>{busy=value;onBusy?.(value)},countries:countryCodes.filter(c=>c!=='ZZ').map(c=>[c,name(c)]),categories:CATS,countryName:name,branches,styles:STYLE_GROUPS});\nconst intelligence=mountUniformInboxIntelligence({\n shadow:sh,embeddedHost:vostek.host,onExit:()=>vostek.close(),openTraining:()=>vostek.open('training'),openReferenceComparison:()=>vostek.open('compare'),openVisualEvaluation:()=>vostek.open('visualv2'),archiveJobs:{list:()=>vostekJournal.listArchiveJobs(),submit:(id,items)=>vostekJournal.submitArchiveJob(id,items)},drive,blockedReason:()=>busy?'Another archive operation is active. Finish it before starting.':loading?'Private catalog is loading. Reopen after refresh completes.':!connected?'Private storage is unavailable. Refresh the library and try again.':!catalogComplete?'Private catalog is incomplete or at its limit. Refresh the library before making changes.':'',getRecords:()=>records,canStart:()=>!userPreview()&&usable()&&!busy&&!loading&&connected&&catalogComplete,alive:usable,\n setBusy:value=>{busy=value;onBusy?.(value)},refresh:refreshCatalog,countries:countryCodes.filter(c=>c!=='ZZ').map(c=>[c,name(c)]),countryName:name,branches,styles:STYLE_GROUPS,\n moveApproved:async(r,s)=>{if(!usable()||!r.inbox||!countryCodes.includes(s.country)||s.country==='ZZ'||!CATS.includes(s.category)||s.conflict)throw Error('Classification requires manual review');const b=branches(s.country,s.category).includes(s.branch)?s.branch:'Unassigned';const st=(STYLE_GROUPS[s.category]||[]).includes(s.style)?s.style:'Unclassified';const dest=[userId,ROOT,storageCategory(s.category),'@country-'+s.country,'@branch-'+clean(b),'@agency-',...(st==='Unclassified'?[]:['@style-'+clean(st)]),...(r.adult?['@rating-18plus']:[]),r.path.split('/').at(-1)].join('/');checked(await drive.move(r.path,dest));selected.delete(r.id)},\n manualReview:(r,s)=>{openSort([r]);if(!$('sortDialog').open)return;if(s.country&&countryCodes.includes(s.country)){pickSortCountry(s.country)}if(s.category&&CATS.includes(s.category)){$('importCategory').value=s.category;importBranches()}if([...$('importBranch').options].some(o=>o.value===s.branch))$('importBranch').value=s.branch;if([...$('importStyle').options].some(o=>o.value===s.style))$('importStyle').value=s.style;$('countryHint').textContent='Intelligence suggestion — verify every classification before organizing.'}\n});\nvostek.attach(intelligence,trainingCenter);"
NEW_BLOCK = "const vostek=createGunnerIntelligenceStudio({shadow:sh,alive:usable,allowed:()=>usable()&&!userPreview(),archiveReady:()=>connected&&catalogComplete,userId,client,drive,getRecords:()=>records,journal:vostekJournal,countries:countryCodes.filter(c=>c!=='ZZ').map(c=>[c,name(c)]),categories:CATS,branches,styles:STYLE_GROUPS,onVisibility:value=>{vostekVisible=value;if(!usable())return;const scroll=shellEl().scrollTop;tacticalChat?.sync();thumbGeneration++;jobs=[];observer?.disconnect();cache.clear();if(value){warRoom.stop();$('directory').replaceChildren();$('dominionCountries').replaceChildren()}else{renderDirectory();shellEl().scrollTop=scroll}}});"
STUDIO_SHA = "61c78f44e1a26a1077ba7c360ffa62a55ae3fec5b162eb2718aef27c31ec9555"
STUDIO = gzip.decompress(base64.b64decode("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"))
SITE_ROOT = Path("/opt/blackcell/releases")
BACKUP_ROOT = Path("/opt/blackcell/gunner-vision/vostek4-deployments")
WEB = "blackcell-os-web"
SERVICES = [WEB, "blackcell-uniform-ai", "blackcell-gunner-local-gunner-1", "blackcell-gunner-local-ollama-1"]
NETWORK = "blackcell-gunner-local_inference"
GENESIS = [Path("/opt/blackcell/genesis/secrets/disabled"), Path("/opt/blackcell/genesis/broker-private/disabled")]
DASH = "blackcell-global-uniform-dashboard.js"
STUDIO_NAME = "blackcell-gunner-intelligence-studio.js"
HTML = "uniform-world.html"
ALLOWED_FILES = {DASH, STUDIO_NAME, HTML}
COUNTS = {"PASS": 0, "FAIL": 0, "SKIP": 0}
REPORT = None

class Stop(RuntimeError):
    pass

def log(kind, msg):
    if kind in COUNTS:
        COUNTS[kind] += 1
    line = f"[{kind}] {msg}"
    print(line, flush=True)
    if REPORT:
        with REPORT.open("a", encoding="utf-8") as f:
            f.write(line + "\n")

def require(ok, msg):
    if not ok:
        raise Stop(msg)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def info(path):
    if path.is_symlink():
        raise Stop("Refusing symlink: " + str(path))
    if not path.exists():
        return None
    st = path.stat()
    require(stat.S_ISREG(st.st_mode) and st.st_nlink == 1, "Expected a regular, singly linked file: " + str(path))
    require(st.st_size <= 8 * 1024 * 1024, "Unexpected large website asset: " + str(path))
    return {"sha": digest(path.read_bytes()), "mode": stat.S_IMODE(st.st_mode), "uid": st.st_uid, "gid": st.st_gid}

def run(args, data=None, sec=30):
    p = subprocess.run(args, input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=sec)
    if p.returncode:
        # Avoid accidentally placing configurations or credentials in the report.
        raise Stop(f"{args[0]} command failed: exit {p.returncode} ({args[1] if len(args)>1 else ''})")
    return p.stdout

def docker_inspect(names):
    return json.loads(run(["docker", "inspect", *names]))

def active_site():
    item = docker_inspect([WEB])[0]
    require(item["State"]["Running"] is True, "Website container is not running.")
    mounts = [m for m in item["Mounts"] if m.get("Destination") == "/usr/share/nginx/html" and m.get("Type") == "bind"]
    require(len(mounts) == 1, "Expected exactly one live website bind mount.")
    site = Path(mounts[0]["Source"])
    require(site.is_absolute() and site == site.resolve() and site.is_dir() and site.parent == SITE_ROOT,
            "Unexpected release mount; refusing to modify any other directory.")
    return site, item

def baseline():
    values = {}
    for d in docker_inspect(SERVICES):
        require(d["State"]["Running"] is True, "Production service is not running: " + d["Name"])
        v = d["HostConfig"]
        values[d["Name"]] = {
            "id": d["Id"], "image": d["Image"], "memory": v.get("Memory"), "nanocpus": v.get("NanoCpus"),
            "cpuset": v.get("CpusetCpus"), "restarts": d.get("RestartCount"),
            "networks": sorted(d["NetworkSettings"]["Networks"])
        }
    network = json.loads(run(["docker", "network", "inspect", NETWORK]))[0]
    require(network.get("Internal") is True, "Production inference network is not private.")
    values["inference"] = {"id": network["Id"], "members": sorted((network.get("Containers") or {}).keys())}
    for path in GENESIS:
        require(path.is_file() and not path.is_symlink(), "GENESIS lockdown marker missing: " + str(path))
    return values

def request_local(port, path, host, body=None):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    try:
        headers = {"Host": host, "Accept-Encoding": "identity", "Cache-Control": "no-cache"}
        if body is not None:
            headers.update({"Content-Type": "application/json", "Origin": "https://blackcellcorp.com"})
        conn.request("GET" if body is None else "POST", path, body=body, headers=headers)
        resp = conn.getresponse()
        data = resp.read(8 * 1024 * 1024 + 1)
        require(len(data) <= 8 * 1024 * 1024, "Unexpected HTTP response size.")
        return resp.status, data
    finally:
        conn.close()

def guard_apis():
    # Only anonymous synthetic requests. No photos, auth credentials or live inference.
    for route, action in (("/uniform-ai/v1", "status"), ("/gunner-local/v1", "status")):
        try:
            code, _ = request_local(8081, route, "api.blackcellcorp.com",
                                    json.dumps({"action": action}).encode())
        except OSError as exc:
            raise Stop(f"Could not validate local private API {route}: {type(exc).__name__}") from None
        require(code in (401, 403), f"{route} did not return expected auth denial (HTTP {code}).")
        log("PASS", f"Anonymous access denied: {route} (HTTP {code})")
    try:
        code, _ = request_local(8081, "/gunner-vision/v1", "api.blackcellcorp.com", b'{"action":"scan"}')
        if code in (401, 403):
            log("PASS", "Independent vision endpoint denies anonymous requests; authenticated readiness still unverified.")
        elif code in (404, 502, 503, 504):
            log("SKIP", f"Independent vision endpoint not available (HTTP {code}); studio can still be installed.")
        else:
            raise Stop(f"Unexpected anonymous independent vision response (HTTP {code}); review required.")
    except OSError:
        log("SKIP", "Independent vision endpoint could not be reached; no backend installed.")

def patch_dashboard(source, stamp):
    # Two exact integration bodies are known: the reviewed GitHub source and the
    # observed VPS source, which does not mount the private tactical chat.
    variants = [(OLD_BLOCK, NEW_BLOCK)]
    if OLD_BLOCK.count("tacticalChat?.sync();") == 1 and NEW_BLOCK.count("tacticalChat?.sync();") == 1:
        variants.append((OLD_BLOCK.replace("tacticalChat?.sync();", "", 1),
                         NEW_BLOCK.replace("tacticalChat?.sync();", "", 1)))
    matches = [(a,b) for a,b in variants if source.count(a)==1]
    require(len(matches)==1 and sum(source.count(a) for a,_ in variants)==1,
            "Legacy VOSTEK mount differs from both verified variants. No blind patch.")
    old_body, new_body = matches[0]
    # Match named imports structurally. Only remove the exact legacy names;
    # preserve all other exports even when the live build imports a different subset.
    pattern = re.compile(r"""(?m)^import[ \t]*\{([^{}\r\n]*)\}[ \t]+from[ \t]+(['"])([^'"\r\n]+)\2[ \t]*;[ \t]*$""")
    out = source
    for removed in ("mountUniformInboxIntelligence", "createVostekWorkspace", "mountUniformServerTrainingCenter"):
        found = []
        for match in pattern.finditer(out):
            names = [x.strip() for x in match.group(1).split(",") if x.strip()]
            if removed in names:
                require(names.count(removed)==1 and all(re.fullmatch(r"[A-Za-z_$][\w$]*(?:\s+as\s+[A-Za-z_$][\w$]*)?", n) for n in names),
                        "Unsupported import specifier layout: " + removed)
                found.append((match,names))
        require(len(found)==1, "Expected one exact named import for " + removed)
        match,names = found[0]
        kept = [n for n in names if n != removed]
        if kept:
            relative_start = match.start(1)-match.start()
            relative_end = match.end(1)-match.start()
            old_line = match.group(0)
            replacement = old_line[:relative_start]+",".join(kept)+old_line[relative_end:]
        else:
            replacement = ""
        if removed == "mountUniformServerTrainingCenter":
            replacement += ("\n" if replacement else "") + f"import {{createGunnerIntelligenceStudio}} from './{STUDIO_NAME}?v={stamp}';"
        # Remove the newline too when the whole legacy import is removed.
        end = match.end()
        if not replacement and out[end:end+1]=="\n":
            end += 1
        out = out[:match.start()] + replacement + out[end:]
    out = out.replace(old_body, new_body, 1)
    for before, after in (
        ("BLACKCELL VOSTEK 3.0", "VOSTEK 4.0 · Gunner Intelligence Studio"),
        ("Open VOSTEK Intelligence", "Open Gunner Intelligence Studio"),
        ("Open the unified scanner and AI training workspace.", "Open the private Gunner visual evidence and review workspace."),
        (" VOSTEK Intelligence", " Gunner Intelligence Studio"),
    ):
        out = out.replace(before, after)
    for forbidden in ("createVostekWorkspace(", "mountUniformServerTrainingCenter(", "mountUniformInboxIntelligence(", "vostek.attach("):
        require(forbidden not in out, "Legacy mount still present: " + forbidden)
    require(out.count("const vostek=createGunnerIntelligenceStudio(") == 1, "Unexpected number of new workspace mounts.")
    return out

def patch_html(source, stamp):
    # Reject an integrity-protected direct inclusion; the installer must not silently invalidate SRI.
    if re.search(r"<script\b(?=[^>]*blackcell-global-uniform-dashboard\.js)(?=[^>]*\bintegrity\s*=)[^>]*>", source, re.I):
        raise Stop("Dashboard HTML uses a script integrity attribute. Manual release required.")
    pattern = r"(blackcell-global-uniform-dashboard\.js)(?:\?[^\s\"'<>]*)?(?=[\"'\s<>])"
    return re.subn(pattern, lambda m: m.group(1) + "?vostekStudio=" + stamp, source)

def check_js(data):
    require(shutil.which("node") is not None, "Node.js not found on VPS. No deployment performed; send this report so syntax validation can be arranged.")
    run(["node", "--input-type=module", "--check"], data=data, sec=30)

def verify_mount(site, item, assets):
    latest, live = active_site()
    require(latest == site and live["Id"] == item["Id"], "Active release changed during verification.")
    for name, expected in assets.items():
        result = run(["docker", "exec", WEB, "sha256sum", "/usr/share/nginx/html/" + name]).decode().split()
        require(result and result[0] == expected, "Container asset checksum mismatch: " + name)
    log("PASS", "All changed assets match inside the running website container.")
    ports = live.get("NetworkSettings", {}).get("Ports", {}).get("80/tcp") or []
    bindings = [p for p in ports if p.get("HostIp") in ("127.0.0.1", "0.0.0.0") and str(p.get("HostPort", "")).isdigit()]
    if not bindings:
        log("SKIP", "No directly reachable local website port; container checksums verified.")
        return
    # Verify actual nginx HTTP serving, including exact served bytes.
    port = int(bindings[0]["HostPort"])
    for name, expected in assets.items():
        code, raw = request_local(port, "/" + name + "?vostekInstaller=" + expected[:12], "blackcellcorp.com")
        require(code == 200 and digest(raw) == expected, f"Website HTTP bytes differ: {name} (HTTP {code}).")
    log("PASS", "Website nginx served the exact new asset bytes over loopback.")

def write_atomic(path, data, meta):
    fd, tmp = tempfile.mkstemp(prefix=".vostek4-", dir=path.parent)
    temp = Path(tmp)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
            os.fchmod(f.fileno(), meta["mode"])
            os.fchown(f.fileno(), meta["uid"], meta["gid"])
            f.flush()
            os.fsync(f.fileno())
        os.replace(temp, path)
        dfd = os.open(path.parent, os.O_DIRECTORY)
        try:
            os.fsync(dfd)
        finally:
            os.close(dfd)
    finally:
        if temp.exists():
            temp.unlink()

def save_manifest(path, manifest):
    with path.open("x", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
        f.write("\n")
        f.flush()
        os.fsync(f.fileno())

def revert_files(site, backup, manifest):
    # Reverse the installation order. Never overwrite a newer, unrelated edit.
    failures = []
    for name, entry in reversed(list(manifest["files"].items())):
        try:
            require(name in ALLOWED_FILES, "Unknown rollback asset.")
            target = site / name
            current = info(target)
            before, after = entry["before"], entry["after"]
            current_sha = current["sha"] if current else None
            if current_sha == (before["sha"] if before else None):
                continue
            require(current_sha == after["sha"], "Rollback conflict (file has since changed): " + name)
            if before is None:
                target.unlink()
            else:
                original = backup / (name + ".original")
                raw = original.read_bytes()
                require(digest(raw) == before["sha"], "Original backup integrity failure: " + name)
                write_atomic(target, raw, before)
            log("PASS", "Restored " + name)
        except Exception as e:
            failures.append(str(e))
    if failures:
        raise Stop("Rollback incomplete: " + "; ".join(failures))

def create_backup_root():
    require(BACKUP_ROOT.parent.is_dir() and not BACKUP_ROOT.parent.is_symlink(),
            "Expected existing Gunner Vision directory.")
    BACKUP_ROOT.mkdir(mode=0o700, exist_ok=True)
    require(BACKUP_ROOT.is_dir() and BACKUP_ROOT.resolve() == BACKUP_ROOT,
            "Unsafe backup path.")
    require(BACKUP_ROOT.stat().st_uid == 0 and stat.S_IMODE(BACKUP_ROOT.stat().st_mode) & 0o077 == 0,
            "Backup directory must be root-owned and private.")

def checked_backup(arg):
    b = Path(arg)
    require(b.is_absolute() and not b.is_symlink() and b.resolve() == b and b.parent == BACKUP_ROOT and b.is_dir(),
            "Rollback path must be an exact saved deployment directory.")
    return b

def installer(apply):
    global REPORT
    require(os.geteuid() == 0, "Run as root on the BLACKCELL VPS.")
    require(digest(STUDIO) == STUDIO_SHA, "Embedded studio source failed its checksum.")
    create_backup_root()
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup = Path(tempfile.mkdtemp(dir=BACKUP_ROOT, prefix=stamp + "-"))
    REPORT = backup / "deployment.log"
    log("INFO", f"VOSTEK 4.0 first design | {'APPLY' if apply else 'CHECK ONLY'}")
    log("INFO", "Reviewed source commit: " + SOURCE_COMMIT)
    log("INFO", "Report: " + str(REPORT))
    site, item = active_site()
    start = baseline()
    log("PASS", "Active website release found: " + site.name)
    log("PASS", "Gunner, uniform service and Ollama running; both GENESIS lockdowns retained.")
    guard_apis()
    dash_meta = info(site / DASH)
    require(dash_meta is not None, "Active dashboard source missing.")
    original = (site / DASH).read_bytes()
    require(digest(original) == dash_meta["sha"], "Dashboard changed during preflight.")
    source = original.decode("utf-8")
    existing_studio = info(site / STUDIO_NAME)
    if "const vostek=createGunnerIntelligenceStudio(" in source:
        require(existing_studio and existing_studio["sha"] == STUDIO_SHA, "Different studio build already mounted; no overwrite.")
        verify_mount(site, item, {DASH: dash_meta["sha"], STUDIO_NAME: STUDIO_SHA})
        log("PASS", "VOSTEK 4.0 already installed.")
        return "ALREADY INSTALLED"
    require(existing_studio is None, "A studio module already exists outside this installer; review before overwriting.")
    patched = patch_dashboard(source, stamp).encode("utf-8")
    log("PASS", "Exact legacy UI anchors match; unrelated live source preserved.")
    check_js(STUDIO)
    check_js(patched)
    log("PASS", "Both JavaScript files pass Node syntax checks.")
    data = {STUDIO_NAME: STUDIO, DASH: patched}
    old = {STUDIO_NAME: None, DASH: dash_meta}
    html_meta = info(site / HTML)
    require(html_meta is not None, "Uniform Dominion HTML missing.")
    html = (site / HTML).read_bytes()
    require(digest(html) == html_meta["sha"], "HTML changed during preflight.")
    html_next, changed = patch_html(html.decode("utf-8"), stamp)
    if changed:
        data[HTML] = html_next.encode("utf-8")
        old[HTML] = html_meta
        log("PASS", f"Cache revision updated in {HTML} ({changed} direct reference(s)).")
    else:
        log("SKIP", "No direct dashboard reference in Uniform Dominion HTML; browser hard refresh/cache purge may be needed.")

    manifest = {"schema": 1, "site": str(site), "container_id": item["Id"], "source_commit": SOURCE_COMMIT, "files": {}}
    for name, raw in data.items():
        original_meta = old[name]
        if original_meta:
            original_raw = (site / name).read_bytes()
            require(digest(original_raw) == original_meta["sha"], "Asset changed before backup: " + name)
            (backup / (name + ".original")).write_bytes(original_raw)
        metadata = original_meta or {"uid": dash_meta["uid"], "gid": dash_meta["gid"], "mode": 0o644}
        after = {**metadata, "sha": digest(raw)}
        (backup / (name + ".next")).write_bytes(raw)
        manifest["files"][name] = {"before": original_meta, "after": after}
    save_manifest(backup / "manifest.json", manifest)
    log("PASS", "Protected original backups and exact deployment manifest saved.")
    if not apply:
        log("SKIP", "Check only: no live asset changed.")
        return "PREFLIGHT PASSED — NOT INSTALLED"

    try:
        require(active_site()[0] == site and baseline() == start, "Production changed since preflight.")
        for name, entry in manifest["files"].items():
            require(info(site / name) == entry["before"], "Concurrent live edit detected: " + name)
        for name, raw in data.items():
            require(info(site / name) == manifest["files"][name]["before"], "Concurrent edit detected during deployment: " + name)
            write_atomic(site / name, raw, manifest["files"][name]["after"])
        verify_mount(site, item, {name: digest(raw) for name, raw in data.items()})
        require(baseline() == start, "Production resource or network baseline changed.")
        log("PASS", "Production services, CPU, memory, inference network and GENESIS lockdown unchanged.")
        log("PASS", "Legacy VOSTEK 3.0 workspace no longer mounted in the active dashboard.")
    except BaseException:
        log("INFO", "Deployment incomplete; checking and restoring only this installer's changed files.")
        revert_files(site, backup, manifest)
        log("INFO", "Rollback attempted; original backups retained.")
        raise
    log("INFO", "Rollback directory: " + str(backup))
    log("SKIP", "Authenticated real-photo scan, tablet rendering and model training remain manually verified operations.")
    return "INTERFACE INSTALLED — REAL PHOTO TEST PENDING"

def rollback(arg):
    global REPORT
    require(os.geteuid() == 0, "Run rollback as root.")
    backup = checked_backup(arg)
    REPORT = backup / "deployment.log"
    manifest = json.loads((backup / "manifest.json").read_text(encoding="utf-8"))
    require(manifest.get("schema") == 1 and manifest.get("source_commit") == SOURCE_COMMIT, "Unrecognized backup manifest.")
    site, item = active_site()
    require(str(site) == manifest.get("site") and item["Id"] == manifest.get("container_id"),
            "Active release or container changed since install. Refusing rollback against another deployment.")
    revert_files(site, backup, manifest)
    return "ROLLBACK COMPLETE"

def self_test():
    fixture = """import {mountUniformInboxIntelligence,safePreviewDimensions} from './old.js';
import {createVostekWorkspace,createGunnerPrivateChat,knowledgeBranchFlag} from './vostek.js';
import {mountUniformServerTrainingCenter} from './training.js';
const preserve = 'unrelated website data';
""" + OLD_BLOCK + "\n// BLACKCELL VOSTEK 3.0\n"
    p = patch_dashboard(fixture, "self-test")
    require("const preserve = 'unrelated website data';" in p, "Unrelated source modified.")
    require(p.count("const vostek=createGunnerIntelligenceStudio(") == 1 and "createVostekWorkspace(" not in p, "Mount replacement failed.")
    log("PASS", "Minimal dashboard patch preserves unrelated source.")
    variant = fixture.replace(OLD_BLOCK, OLD_BLOCK.replace("tacticalChat?.sync();", "", 1))
    variant = variant.replace("createVostekWorkspace,createGunnerPrivateChat,knowledgeBranchFlag",
                              "knowledgeBranchFlag, createVostekWorkspace")
    variant = variant.replace("import {mountUniformServerTrainingCenter}",
                              "import { mountUniformServerTrainingCenter }")
    changed = patch_dashboard(variant, "variant-test")
    require("import {knowledgeBranchFlag}" in changed, "Live secondary import was not preserved.")
    require("tacticalChat?.sync();" not in changed, "Invented absent tactical chat dependency.")
    log("PASS", "Observed VPS mount and alternative named import layout reconciled.")

    for bad in (fixture.replace(OLD_BLOCK, "modified"), fixture + OLD_BLOCK):
        try:
            patch_dashboard(bad, "test")
        except Stop:
            continue
        raise Stop("Unsafe source variant accepted.")
    log("PASS", "Changed and duplicate legacy integration anchors rejected.")
    html, n = patch_html('<script type="module" src="./blackcell-global-uniform-dashboard.js?v=old"></script>', "test")
    require(n == 1 and "?vostekStudio=test" in html, "Cache revision failed.")
    try:
        patch_html('<script src="blackcell-global-uniform-dashboard.js" integrity="sha256-x"></script>', "test")
    except Stop:
        pass
    else:
        raise Stop("Integrity-protected asset accepted.")
    log("PASS", "Cache revision and integrity guard tested.")
    require(digest(STUDIO) == STUDIO_SHA, "Embedded checksum differs.")
    check_js(STUDIO)
    log("PASS", "Embedded complete studio source verified and syntax checked.")
    with tempfile.TemporaryDirectory() as td:
        b = Path(td)
        site = b / "site"
        site.mkdir()
        previous = b"old dashboard"
        new = b"new dashboard"
        f = site / DASH
        f.write_bytes(previous)
        m = info(f)
        (b / (DASH + ".original")).write_bytes(previous)
        m2 = {**m,"sha":digest(new)}
        write_atomic(f,new,m2)
        require(digest(f.read_bytes()) == m2["sha"], "Atomic install failed.")
        revert_files(site,b,{"files":{DASH:{"before":m,"after":m2}}})
        require(f.read_bytes() == previous, "Rollback failed.")
        f.write_bytes(b"third party edit")
        try:
            revert_files(site,b,{"files":{DASH:{"before":m,"after":m2}}})
        except Stop:
            pass
        else:
            raise Stop("Rollback overwrote unrelated edit.")
        require(f.read_bytes() == b"third party edit", "Concurrent file lost.")
        # New asset is removed only if its deployed checksum still matches.
        f = site / STUDIO_NAME
        write_atomic(f, b"new studio", m)
        revert_files(site,b,{"files":{STUDIO_NAME:{"before":None,"after":{**m,"sha":digest(b"new studio")}}}})
        require(not f.exists(), "New asset rollback failed.")
    log("PASS", "Atomic write, original restoration, new-asset removal and conflict protection tested.")
    return "SELF TESTS PASSED"

def main():
    parser = argparse.ArgumentParser(description="BLACKCELL VOSTEK 4.0 guarded frontend installer")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--apply", action="store_true", help="Install after all preflight checks pass")
    group.add_argument("--check", action="store_true", help="Preflight only (default)")
    group.add_argument("--rollback", metavar="BACKUP_DIRECTORY", help="Roll back an unchanged active deployment")
    group.add_argument("--self-test", action="store_true", help="Run offline installer tests; no Docker or production access")
    args = parser.parse_args()
    result = "CORRECTIONS REQUIRED"
    rc = 1
    try:
        if args.self_test:
            result = self_test()
        else:
            require(os.geteuid() == 0, "Run on the BLACKCELL VPS as root.")
            lockfd = os.open("/run/lock/blackcell-vostek4-deploy.lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
            with os.fdopen(lockfd, "w") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                result = rollback(args.rollback) if args.rollback else installer(args.apply)
        rc = 0
    except Exception as e:
        log("FAIL", str(e))
    finally:
        log("INFO", f"PASSED={COUNTS['PASS']} FAILED={COUNTS['FAIL']} SKIPPED={COUNTS['SKIP']}")
        log("INFO", "RESULT: " + result)
        if REPORT:
            print("Report:", REPORT, flush=True)
    return rc

if __name__ == "__main__":
    sys.exit(main())

BLACKCELL_VOSTEK4_INSTALLER
