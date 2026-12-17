"""Run with Python 3 and PyYAML: python3 .github/tests/test_release_azure_containerapp.py"""

import subprocess
import tempfile
import unittest
from pathlib import Path

import yaml


class ContainerAppRelease(unittest.TestCase):
    def setUp(self):
        workflow = Path(__file__).parents[1] / "workflows/release-azure-containerapp-v1.yaml"
        self.steps = yaml.safe_load(workflow.read_text())["jobs"]["release"]["steps"]

    def test_renew_azure_login_after_acr_push_before_deployment(self):
        steps = self.steps
        build_login, deploy_login = [
            i for i, step in enumerate(steps)
            if step.get("uses") == "pagopa/dx/actions/csp-login@main"
        ]
        push = next(i for i, step in enumerate(steps) if ":docker:push" in step.get("run", ""))
        deploy = next(i for i, step in enumerate(steps) if "az config set" in step.get("run", ""))

        self.assertLess(build_login, push)
        self.assertEqual(steps[build_login]["if"], steps[push]["if"])
        self.assertLess(push, deploy_login)
        self.assertNotIn("if", steps[deploy_login])
        self.assertLess(deploy_login, deploy)

    def test_revision_uses_digest_from_this_push(self):
        steps = {step["id"]: step for step in self.steps if "id" in step}
        image = steps["image"]
        self.assertEqual(image["env"]["ACR_DIGEST"], "${{ steps.acr_push.outputs.digest }}")
        self.assertEqual(
            steps["create_new_revision"]["env"]["IMAGE_REF"],
            "${{ steps.image.outputs.image_ref }}",
        )
        repository = "example.azurecr.io/payments/api"
        digest = "sha256:" + "a" * 64
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "output"
            subprocess.run(
                ["bash", "-c", image["run"]],
                env={
                    "GITHUB_OUTPUT": str(output),
                    "ACR_REPOSITORY": repository,
                    "ACR_DIGEST": digest,
                    "RELEASE_TAG": "",
                },
                check=True,
            )
            self.assertEqual(output.read_text(), f"image_ref={repository}@{digest}\n")


if __name__ == "__main__":
    unittest.main()
