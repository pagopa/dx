// Secretless Docker login to Azure Container Registry (ACR) for `docker:push`.
// The workflow signs in to Azure and passes only a short-lived Entra token for
// the ACR audience, so Nx and its plugins never hold the Azure CLI session.
// The token is exchanged for an ACR refresh token, which reaches
// `docker login` on stdin and never appears in arguments or logs.
import { spawnSync } from "node:child_process";
import { z } from "zod/v4";

// Fixed username ACR expects for refresh-token logins.
const acrTokenUsername = "00000000-0000-0000-0000-000000000000";
const exchangeTimeoutMs = 30_000;

export interface AcrCredentials {
  /** Entra token for the `https://containerregistry.azure.net` audience. */
  readonly accessToken?: string;
  /** Optional tenant forwarded to the token exchange. */
  readonly tenant?: string;
}

/** Environment variable holding the temporary ACR-audience Entra token. */
export const acrAccessTokenVariable = "ACR_ACCESS_TOKEN";

/** Reads the ACR token and optional tenant passed by the calling workflow. */
export const readAcrCredentials = (
  env: Readonly<Record<string, string | undefined>>,
): AcrCredentials => ({
  accessToken: env[acrAccessTokenVariable],
  tenant: env.ARM_TENANT_ID,
});

const acrExchangeSchema = z.object({
  refresh_token: z.string().min(1),
});

/** Returns the ACR login server of an image name, or undefined for other registries. */
export const getAcrLoginServer = (imageName: string): string | undefined => {
  const host = imageName.split("/")[0];
  return host.endsWith(".azurecr.io") ? host : undefined;
};

// Parse errors can quote the input, which here contains a token, so they are
// dropped rather than attached as a cause.
const parseJsonOrUndefined = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const exchangeForRefreshToken = async (
  loginServer: string,
  accessToken: string,
  tenant: string | undefined,
  fetchImpl: typeof fetch,
): Promise<string> => {
  const response = await fetchImpl(`https://${loginServer}/oauth2/exchange`, {
    body: new URLSearchParams({
      access_token: accessToken,
      grant_type: "access_token",
      service: loginServer,
      ...(tenant ? { tenant } : {}),
    }),
    method: "POST",
    signal: AbortSignal.timeout(exchangeTimeoutMs),
  });
  if (!response.ok) {
    throw new Error(
      `Azure Container Registry ${loginServer} rejected the token exchange (HTTP ${response.status}). Check that the token is current and the identity has AcrPush on the registry.`,
    );
  }

  const parsed = acrExchangeSchema.safeParse(
    parseJsonOrUndefined(await response.text()),
  );
  if (!parsed.success) {
    throw new Error(
      `Azure Container Registry ${loginServer} did not return a refresh token.`,
    );
  }
  return parsed.data.refresh_token;
};

/** Logs Docker in to an ACR login server with a temporary Entra token. */
export const loginToAcr = async (
  loginServer: string,
  { accessToken, tenant }: AcrCredentials,
  fetchImpl: typeof fetch = fetch,
): Promise<void> => {
  if (!accessToken) {
    throw new Error(
      `ACR_ACCESS_TOKEN is required to push to ${loginServer}. Sign in to Azure in the workflow and export a token from 'az account get-access-token --resource https://containerregistry.azure.net'.`,
    );
  }
  const refreshToken = await exchangeForRefreshToken(
    loginServer,
    accessToken,
    tenant || undefined,
    fetchImpl,
  );
  const result = spawnSync(
    "docker",
    ["login", loginServer, "--username", acrTokenUsername, "--password-stdin"],
    { input: refreshToken, stdio: ["pipe", "inherit", "inherit"] },
  );
  if (result.error || result.status !== 0) {
    throw new Error(`docker login to ${loginServer} failed.`, {
      cause: result.error,
    });
  }
};

/** Removes the stored ACR credential so it does not outlive the push. */
export const logoutFromAcr = (loginServer: string): void => {
  const result = spawnSync("docker", ["logout", loginServer], {
    stdio: "inherit",
  });
  if (result.error || result.status !== 0) {
    console.warn(
      `[@pagopa/nx-docker] docker logout from ${loginServer} failed; the credential stays in the Docker config until it expires.`,
    );
  }
};
