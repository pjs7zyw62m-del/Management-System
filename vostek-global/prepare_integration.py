"""Prepare copies only; never modify the live release or restart containers."""
import ast
import pathlib
import shutil
import sys

service, dashboard, output = map(pathlib.Path, sys.argv[1:])
output.mkdir(parents=True, exist_ok=False)
source = service.read_text()
tree = ast.parse(source)
dispatch = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "dispatch"]
assert len(dispatch) == 1
fn = dispatch[0]
assert [a.arg for a in fn.args.args][:3] == ["store", "owner", "body"]
lines = source.splitlines(keepends=True)
first = fn.body[0]
if isinstance(first, ast.Expr) and isinstance(first.value, ast.Constant) and isinstance(first.value.value, str):
    first = fn.body[1]
indent = " " * first.col_offset
lines.insert(first.lineno-1, indent + "from registry_api import ACTIONS, registry_dispatch\n" + indent + "if body.get('action') in ACTIONS:\n" + indent + "    return registry_dispatch(owner, body)\n")
patched = "".join(lines)
ast.parse(patched)
(output / service.name).write_text(patched)
base = pathlib.Path(__file__).resolve().parent
shutil.copy2(base / "registry_api.py", output)
shutil.copy2(base / "registry-ui.mjs", output)
js = dashboard.read_text()
anchor = "const vostekJournal=(()=>{"
assert js.count(anchor) == 1, "Dashboard integration anchor changed"
# The journal request function is private; mount inside its closure.
request_anchor = "async function request(action, scope, extra={}){"
assert js.count(request_anchor) == 1, "Request signature changed"
insert = """function openGlobalRegistry(){
 if(userPreview()||!usable())return;
 const panel=document.createElement('dialog');
 panel.style.cssText='width:96vw;max-width:1500px;height:90vh;background:#090b10;color:#fff;border:1px solid #36404a';
 const close=document.createElement('button');close.textContent='Close registry';
 const mount=document.createElement('div');
 panel.append(close,mount);sh.append(panel);
 close.onclick=()=>panel.close();
 panel.addEventListener('close',()=>panel.remove(),{once:true});
 panel.showModal();
 import('./registry-ui.mjs').then(m=>{if(panel.isConnected)m.mountGlobalRegistry(mount,(action,payload)=>request(action,'global',payload));}).catch(()=>{mount.textContent='Registry unavailable';});
}
const registryButton=document.createElement('button');
registryButton.type='button';registryButton.textContent='Global Uniform Registry';
registryButton.style.cssText='position:absolute;right:16px;bottom:16px;z-index:20;background:#101820;color:#b9faff;border:1px solid #467580;padding:8px';
registryButton.onclick=openGlobalRegistry;
sh.append(registryButton);
"""
js = js.replace(request_anchor, insert + "\n" + request_anchor, 1)
(output / dashboard.name).write_text(js)
print("Candidate files prepared; validate owner gating, UI placement, HTTP authentication and rollback before deployment.")
