import importlib.util
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

spec=importlib.util.spec_from_file_location("controller",Path(__file__).with_name("controller.py"))
c=importlib.util.module_from_spec(spec)
spec.loader.exec_module(c)

class InfrastructureTests(unittest.TestCase):
    def test_restore_drill_never_changes_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            backups=root/"backups"
            target=backups/"20261216T000000Z"
            target.mkdir(parents=True)
            path=target/"gunner.sqlite3"
            with sqlite3.connect(path) as db:
                db.execute("CREATE TABLE jobs(id TEXT)")
                db.execute("CREATE TABLE gunner_access_events(id TEXT)")
                db.execute("INSERT INTO jobs VALUES('sample')")
            sha=c.digest(path)
            c.atomic_json(target/"receipt.json",{"sha256":sha,"jobs":1,"scope":"test SQLite database"})
            with patch.object(c,"ROOT",root),patch.object(c,"BACKUPS",backups):
                self.assertEqual(c.verify_latest()["restore_drill"],"passed")
                self.assertEqual(c.digest(path),sha)
                c.atomic_json(target/"receipt.json",{"sha256":"invalid","jobs":1,"scope":"test"})
                with self.assertRaises(RuntimeError):c.verify_latest()
    def test_invalid_database_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"empty.sqlite3"
            with sqlite3.connect(path) as db:db.execute("CREATE TABLE unrelated(id TEXT)")
            with self.assertRaises(RuntimeError):c.verify_database(path)
    def test_atomic_status(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            with patch.object(c,"ROOT",root),patch.object(c,"BACKUPS",root/"backups"),patch.object(c,"inspect",return_value=None):
                data=c.status()
                self.assertEqual(data["services"]["gunner"]["state"],"not_found")
                self.assertEqual(json.loads((root/"status.json").read_text()),data)
    def test_core_and_optional_faults_are_separate(self):
        from types import SimpleNamespace
        services={name:{"state":"running","health":"not_configured","restart_policy":"unless-stopped"} for name in c.SERVICES}
        checks={"owner_gateway":"anonymous_blocked","database":"ready","language_model":"installed","embedding_model":"installed"}
        mem={"MemAvailable_kib":8*1024*1024}
        disk=SimpleNamespace(total=100*1024**3,free=50*1024**3)
        self.assertEqual(c.findings(services,checks,mem,disk),[])
        services["browser-reader"]["state"]="exited"
        checks["database"]="unavailable"
        self.assertEqual(c.findings(services,checks,mem,disk),["optional_service_unavailable:browser-reader","readiness_failed:database"])
    def test_missing_services_do_not_probe(self):
        services={name:{"state":"not_found"} for name in c.SERVICES}
        with patch.object(c,"run") as call,patch.object(c,"gateway_ready") as gateway:
            self.assertEqual(c.readiness(services)["database"],"not_running")
            self.assertEqual(c.resource_stats(services),{})
            call.assert_not_called()
            gateway.assert_not_called()
if __name__=="__main__":unittest.main()
