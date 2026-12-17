#!/usr/bin/env python3
"""Run the action's file-handling steps with real OpenSSL and a stub Azure CLI."""

import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import unittest

ACTION_DIR = Path(__file__).resolve().parent
ACTION = (ACTION_DIR / "action.yaml").read_text()

AZ_STUB = """#!/bin/sh
args="$*"
case "$args" in *"$PFX_PASSWORD"*) exit 1 ;; esac
password_file="${args##*--password @}"
exec openssl pkcs12 -in "${password_file%/*}/certificate_chain.pfx" -passin "file:$password_file" -noout
"""


def step(name):
    block = re.search(rf"- name: {re.escape(name)}\n(?:      .*\n)*?      run: (.*(?:\n {{8}}.*)*)", ACTION)[1]
    return re.sub(r"^\|\n|^ {8}", "", block.strip("'"), flags=re.MULTILINE)


class ActionFilesTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        (self.root / "az").write_text(AZ_STUB)
        (self.root / "az").chmod(0o700)
        self.env = {
            **os.environ,
            "PATH": f"{self.root}:{Path(sys.executable).parent}:{os.environ['PATH']}",
            "RUNNER_TEMP": str(self.root),
            "GITHUB_OUTPUT": str(self.root / "output"),
            "ACTION_PATH": str(ACTION_DIR),
            "CSR_COMMON_NAME": "test.dx.pagopa.it",
            "PRIVATE_KEY_JSON": "{}",
            "REGISTRATION_JSON": "{}",
        }

    def run_step(self, name):
        return subprocess.run(["bash", "-eo", "pipefail", "-c", "umask 022\n" + step(name)],
                              cwd=self.root, env=self.env, capture_output=True, text=True)

    def start(self):
        self.assertEqual(self.run_step("Create private temporary directory").returncode, 0)
        cert_dir = Path((self.root / "output").read_text().split("path=")[-1].strip())
        self.env["CERT_DIR"] = str(cert_dir)
        return cert_dir

    def test_renewal_files_are_private_and_removed(self):
        cert_dir = self.start()
        for name in ("Set Let's Encrypt account files", "Generate the CSR"):
            self.assertEqual(self.run_step(name).returncode, 0, name)
        subprocess.run(["openssl", "x509", "-req", "-inform", "DER", "-in", cert_dir / "csr.der",
                        "-signkey", cert_dir / "csr.key", "-out", cert_dir / "certificate_chain.pem.0"],
                       check=True, capture_output=True)
        self.assertEqual(self.run_step("Convert certificate to PFX").returncode, 0)
        password = (cert_dir / "pfx-password").read_text()
        self.assertRegex(password, r"\A[0-9a-f]{64}\Z")
        self.assertEqual(stat.S_IMODE(cert_dir.stat().st_mode), 0o700)
        for name in ("private_key.json", "registration.json", "csr.key", "pfx-password", "certificate_chain.pfx"):
            self.assertEqual(stat.S_IMODE((cert_dir / name).stat().st_mode), 0o600, name)
        self.env["PFX_PASSWORD"] = password
        self.assertEqual(self.run_step("Upload the certificate to Key Vault").returncode, 0)
        self.assertEqual(self.run_step("Cleanup temporary files").returncode, 0)
        self.assertFalse(cert_dir.exists())

    def test_missing_runner_temp_writes_no_path(self):
        for runner_temp in ("", str(self.root / "missing")):
            self.env["RUNNER_TEMP"] = runner_temp
            self.assertNotEqual(self.run_step("Create private temporary directory").returncode, 0)
            self.assertFalse((self.root / "output").exists())

    def test_failed_conversion_is_cleaned_up(self):
        cert_dir = self.start()
        self.assertNotEqual(self.run_step("Convert certificate to PFX").returncode, 0)
        self.assertIn("- name: Cleanup temporary files\n      if: always()", ACTION)
        self.assertEqual(self.run_step("Cleanup temporary files").returncode, 0)
        self.assertFalse(cert_dir.exists())


if __name__ == "__main__":
    unittest.main()
