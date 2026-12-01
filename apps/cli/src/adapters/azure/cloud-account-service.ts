import type { TokenCredential } from "@azure/identity";

import { AuthorizationManagementClient } from "@azure/arm-authorization";
import { KeyVaultManagementClient } from "@azure/arm-keyvault";
import { ManagedServiceIdentityClient } from "@azure/arm-msi";
import { ResourceGraphClient } from "@azure/arm-resourcegraph";
import { ResourceManagementClient } from "@azure/arm-resources";
import { SubscriptionClient } from "@azure/arm-resources-subscriptions";
import { StorageManagementClient } from "@azure/arm-storage";
import { SecretClient } from "@azure/keyvault-secrets";
import { BlobServiceClient } from "@azure/storage-blob";
import { getLogger } from "@logtape/logtape";
import { Client } from "@microsoft/microsoft-graph-client";
import * as assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { lookup } from "node:dns/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod/v4";

import {
  CloudAccount,
  type CloudAccountService,
  RunnerAppCredentialsError,
  type RunnerAppCredentialsLookup,
} from "../../domain/cloud-account.js";
import {
  type EnvironmentId,
  EnvironmentShortValue,
  getEnvironmentShort,
} from "../../domain/environment.js";
import { type GitHubRepo } from "../../domain/github-repo.js";
import {
  GitHubAppCredentials,
  githubAppCredentialsSchema,
  type GitHubService,
} from "../../domain/github.js";
import {
  type TerraformBackend,
  terraformBackendSchema,
  terraformStateContainerName,
} from "../../domain/remote-backend.js";
import {
  isAzureLocation,
  locations,
  locationShort,
  LocationShortValue,
} from "./locations.js";
import { plannedTerraformBackend } from "./terraform-backend.js";

// We are only interested in these properties for now;
// the actual result structure contains the full cloud resource object
export const resourceGraphDataSchema = z.object({
  location: z.enum(locations),
  name: z.string(),
  resourceGroup: z.string(),
});

const graphUserResponseSchema = z.object({
  id: z.string(),
});

const graphGroupMembershipItemSchema = z.object({
  id: z.string(),
});

const graphGroupMembershipResponseSchema = z.object({
  "@odata.nextLink": z.string().optional(),
  value: z.array(graphGroupMembershipItemSchema),
});

const builtInRoleDefinitionIds = {
  contributor: "b24988ac-6180-42a0-ab88-20f7382dd24c",
  keyVaultSecretsOfficer: "b86a8fe4-44ce-4948-aee5-eccb2c155cd7",
  owner: "8e3af657-a8ff-443c-a75c-2fe8c4bcb635",
  reader: "acdd72a7-3385-48ef-bd42-f606fba81ae7",
  roleBasedAccessControlAdministrator: "f58310d9-a9f6-439a-9e8d-f62e7b41a168",
  storageBlobDataContributor: "ba92f5b4-2d11-453d-a403-e96b0029c9fe",
} as const;

const bootstrapIdentityRoleDefinitionIds = [
  // These roles let the bootstrap identity run the bootstrapper module from GitHub Actions without extra manual grants.
  builtInRoleDefinitionIds.roleBasedAccessControlAdministrator,
  builtInRoleDefinitionIds.contributor,
  builtInRoleDefinitionIds.storageBlobDataContributor,
] as const;

const stateContainerRoleDefinitionId =
  builtInRoleDefinitionIds.storageBlobDataContributor;
const stateAccessMaxAttempts = 6;
const stateAccessRetryDelayMs = 5_000;

const isStatusCode = (error: unknown, statusCode: number): boolean =>
  typeof error === "object" &&
  error !== null &&
  "statusCode" in error &&
  error.statusCode === statusCode;

const bootstrapCiIdentityRoleDefinitionIds = [
  builtInRoleDefinitionIds.reader,
  builtInRoleDefinitionIds.storageBlobDataContributor,
] as const;

const containerAppsListSecretsRoleName = "PagoPA Container Apps List Secrets";

type BootstrapperIdentity = {
  clientId: string;
  name: BootstrapperIdentityName;
  principalId: string;
};

type BootstrapperIdentityName =
  | `${string}-${EnvironmentShortValue}-${LocationShortValue}-bootstrap-ci-id-${string}`
  | `${string}-${EnvironmentShortValue}-${LocationShortValue}-bootstrap-id-${string}`;

type BootstrapperIdentityParameters = {
  location: string;
  tags: Record<string, string>;
};

type BootstrapperResourceGroupName =
  `${string}-${EnvironmentShortValue}-${LocationShortValue}-common-rg-${string}`;

const keyVaultDnsErrorSchema = z.object({
  code: z.enum(["EAI_AGAIN", "ENOTFOUND"]),
});
const keyVaultDnsReadyMaxAttempts = 30;
const keyVaultDnsReadyRetryDelayMs = 10_000;

const runnerAppSecretNames = {
  clientId: "github-runner-app-client-id",
  id: "github-runner-app-id",
  installationId: "github-runner-app-installation-id",
  key: "github-runner-app-key",
} as const;

const getCommonKeyVaultNamePattern = ({
  name,
  prefix,
}: EnvironmentId): string =>
  `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-${getEnvironmentShort(name)}-(${Object.values(locationShort).join("|")})-common-kv-(0[1-9]|[1-9]\\d)$`;

const getStatusCode = (error: unknown): number | undefined =>
  typeof error === "object" && error !== null && "statusCode" in error
    ? z.number().safeParse(error.statusCode).data
    : undefined;

export class AzureCloudAccountService implements CloudAccountService {
  #credential: TokenCredential;
  #requiredResourceProviders = [
    "Microsoft.Advisor",
    "Microsoft.AlertsManagement",
    "Microsoft.ApiManagement",
    "Microsoft.App",
    "Microsoft.Authorization",
    "Microsoft.AzureTerraform",
    "Microsoft.Cache",
    "Microsoft.Cdn",
    "Microsoft.ContainerInstance",
    "Microsoft.CostManagement",
    "Microsoft.DBforPostgreSQL",
    "Microsoft.KeyVault",
    "Microsoft.ServiceBus",
    "Microsoft.Sql",
    "Microsoft.Storage",
    "Microsoft.Web",
  ] as const;
  #resourceGraphClient: ResourceGraphClient;

  constructor(credential: TokenCredential) {
    this.#resourceGraphClient = new ResourceGraphClient(credential);
    this.#credential = credential;
  }

  async configureGitHubEnvironment(
    cloudAccount: CloudAccount,
    { name, prefix }: EnvironmentId,
    github: GitHubRepo,
    gitHubService: GitHubService,
    runnerAppCredentials: GitHubAppCredentials,
  ): Promise<void> {
    assert.equal(cloudAccount.csp, "azure", "Cloud account must be Azure");
    assert.ok(
      isAzureLocation(cloudAccount.defaultLocation),
      "The default location of the cloud account is not a valid Azure location",
    );

    const short = {
      env: getEnvironmentShort(name),
      location: locationShort[cloudAccount.defaultLocation],
    };
    const resourceGroupName: BootstrapperResourceGroupName = `${prefix}-${short.env}-${short.location}-common-rg-01`;
    const cdIdentityName: BootstrapperIdentityName = `${prefix}-${short.env}-${short.location}-bootstrap-id-01`;
    const ciIdentityName: BootstrapperIdentityName = `${prefix}-${short.env}-${short.location}-bootstrap-ci-id-01`;
    const msiClient = new ManagedServiceIdentityClient(
      this.#credential,
      cloudAccount.id,
    );

    const [cdIdentity, ciIdentity] = await Promise.all([
      this.#getBootstrapperIdentity({
        cloudAccountId: cloudAccount.id,
        identityName: cdIdentityName,
        msiClient,
        resourceGroupName,
      }),
      this.#getBootstrapperIdentity({
        cloudAccountId: cloudAccount.id,
        identityName: ciIdentityName,
        msiClient,
        resourceGroupName,
      }),
    ]);

    const subscriptionClient = new SubscriptionClient(this.#credential);
    const subscription = await subscriptionClient.subscriptions.get(
      cloudAccount.id,
    );
    assert.ok(subscription.tenantId, "Subscription tenant ID is undefined");

    await this.#configureBootstrapperGitHubEnvironments({
      cdIdentityClientId: cdIdentity.clientId,
      cdIdentityName: cdIdentity.name,
      ciIdentityClientId: ciIdentity.clientId,
      ciIdentityName: ciIdentity.name,
      cloudAccountId: cloudAccount.id,
      github,
      gitHubService,
      msiClient,
      name,
      resourceGroupName,
      runnerAppCredentials,
      tenantId: subscription.tenantId,
    });
  }

  async ensureTerraformBackendAccess(
    backend: TerraformBackend,
    additionalBackends: readonly TerraformBackend[] = [],
  ): Promise<void> {
    const { principalIds, userId } = await this.#getCurrentPrincipalIds();
    const backends = new Map(
      [backend, ...additionalBackends].map((candidate) => [
        this.#getStateContainerScope(candidate),
        candidate,
      ]),
    );

    for (const candidate of backends.values()) {
      const storageManagementClient = new StorageManagementClient(
        this.#credential,
        candidate.subscriptionId,
      );
      const storageAccount =
        await storageManagementClient.storageAccounts.getProperties(
          candidate.resourceGroupName,
          candidate.storageAccountName,
        );
      const blobEndpoint = storageAccount.primaryEndpoints?.blob;
      assert.ok(blobEndpoint, "Storage account blob endpoint is undefined");
      const authorizationManagementClient = new AuthorizationManagementClient(
        this.#credential,
        candidate.subscriptionId,
      );

      await this.#ensureStateContainer(storageManagementClient, candidate);
      await this.#ensureStateContainerContributor({
        authorizationManagementClient,
        backend: candidate,
        principalIds,
        userId,
      });
      await this.#verifyStateContainerAccess(
        blobEndpoint,
        candidate.containerName,
      );
    }
  }

  async getRunnerAppCredentials(
    cloudAccount: CloudAccount,
    environment: EnvironmentId,
  ): Promise<RunnerAppCredentialsLookup> {
    const keyVaultName = await this.#findCommonKeyVaultName(
      cloudAccount,
      environment,
    );
    if (!keyVaultName) {
      return { credentials: {}, missingClientId: false };
    }
    const secretClient = new SecretClient(
      `https://${keyVaultName}.vault.azure.net/`,
      this.#credential,
    );
    const logger = getLogger(["gen", "env"]);
    const results = await Promise.all(
      Object.entries(runnerAppSecretNames).map(async ([field, secretName]) => {
        try {
          const secret = await secretClient.getSecret(secretName);
          const value = z.string().trim().min(1).safeParse(secret.value);
          if (value.success) {
            return { field, value: secret.value };
          }
          logger.warn("Secret {secretName} in {keyVaultName} is empty.", {
            keyVaultName,
            secretName,
          });
          return { field, missing: true };
        } catch (cause) {
          const statusCode = getStatusCode(cause);
          if (statusCode === 403 || statusCode === 404) {
            logger.warn(
              "Cannot read {secretName} from {keyVaultName} ({reason}); provide it manually if needed.",
              {
                keyVaultName,
                reason: statusCode === 403 ? "access denied" : "not found",
                secretName,
              },
            );
            return { field, missing: statusCode === 404 };
          }
          throw new RunnerAppCredentialsError(
            `Failed to read ${secretName} from ${keyVaultName}.`,
            {
              cause,
            },
          );
        }
      }),
    );

    return {
      credentials: githubAppCredentialsSchema
        .partial()
        .parse(
          Object.fromEntries(
            results
              .filter((result) => result.value !== undefined)
              .map(({ field, value }) => [field, value]),
          ),
        ),
      missingClientId: results.some(
        (result) => result.field === "clientId" && result.missing === true,
      ),
    };
  }

  async getTerraformBackend(
    cloudAccountId: CloudAccount["id"],
    { name, prefix }: EnvironmentId,
    domain: string,
  ): Promise<TerraformBackend | undefined> {
    const allLocations = Object.values(locationShort).join("|");
    const shortEnv = getEnvironmentShort(name);
    // Check if a storage account with the expected name exists
    // $prefix + environment short + location + "tfstatest" + suffix (e.g., "dxpitntfstatest01")
    // it can return multiple results (e.g. for different location or instance number)
    const resourceName = `${prefix}${shortEnv}(${allLocations})tfstatest(0[1-9]|[1-9]\\d)`;
    const query = `resources
             | where type == 'microsoft.storage/storageaccounts'
             | where name matches regex @'${resourceName}'
            `;
    const result = await this.#resourceGraphClient.resources({
      query,
      subscriptions: [cloudAccountId],
    });
    if (result.totalRecords === 0) {
      return undefined;
    }
    const storageAccounts = z.array(resourceGraphDataSchema).parse(result.data);
    // on multiple results, rank storage accounts by location priority and instance number
    if (storageAccounts.length > 0) {
      storageAccounts.sort((a, b) => {
        // compare locations priority
        const locationComparison =
          locations.indexOf(a.location) - locations.indexOf(b.location);
        if (locationComparison === 0) {
          // same location, compare by name (to get the highest instance number)
          return b.name.localeCompare(a.name);
        }
        return locationComparison;
      });
    }
    return terraformBackendSchema.parse({
      containerName: terraformStateContainerName(domain),
      resourceGroupName: storageAccounts[0].resourceGroup,
      storageAccountName: storageAccounts[0].name,
      subscriptionId: cloudAccountId,
      type: "azurerm",
    });
  }

  async hasUserPermissionToInitialize(
    cloudAccountId: CloudAccount["id"],
  ): Promise<boolean> {
    try {
      // All principal IDs to check (user + all groups)
      const { principalIds: allPrincipalIds } =
        await this.#getCurrentPrincipalIds();

      // Get role assignments for the subscription
      const authClient = new AuthorizationManagementClient(
        this.#credential,
        cloudAccountId,
      );

      const requiredRoles = [
        builtInRoleDefinitionIds.owner, // Owner
        builtInRoleDefinitionIds.keyVaultSecretsOfficer, // Key Vault Secrets Officer
      ];

      const scope = `/subscriptions/${cloudAccountId}`;

      // Collect all role definition IDs assigned to the user or their groups
      const assignedRoleDefinitionIds = new Set<string>();

      for await (const assignment of authClient.roleAssignments.listForScope(
        scope,
      )) {
        // Check if this assignment is for the user or any of their groups
        if (
          assignment.principalId &&
          allPrincipalIds.has(assignment.principalId)
        ) {
          // Extract role definition ID from the full resource ID
          // Format: /subscriptions/{sub}/providers/Microsoft.Authorization/roleDefinitions/{roleId}
          const roleDefId = assignment.roleDefinitionId?.split("/").pop();
          if (roleDefId) {
            assignedRoleDefinitionIds.add(roleDefId);
          }
        }

        // Short-circuit: stop if all required roles have been found
        if (
          requiredRoles.every((requiredRole) =>
            assignedRoleDefinitionIds.has(requiredRole),
          )
        ) {
          return true;
        }
      }

      // Check if all required roles are present
      const hasAllRoles = requiredRoles.every((requiredRole) =>
        assignedRoleDefinitionIds.has(requiredRole),
      );

      return hasAllRoles;
    } catch (error: unknown) {
      // Handle authorization errors (403 Forbidden) - user lacks permissions
      if (
        error &&
        typeof error === "object" &&
        "statusCode" in error &&
        error.statusCode === 403
      ) {
        return false;
      }
      // Re-throw other errors
      throw error;
    }
  }

  async initialize(
    cloudAccount: CloudAccount,
    { name, prefix }: EnvironmentId,
    runnerAppCredentials: GitHubAppCredentials,
    github: GitHubRepo,
    gitHubService: GitHubService,
    tags: Record<string, string> = {},
  ): Promise<void> {
    assert.equal(cloudAccount.csp, "azure", "Cloud account must be Azure");
    assert.ok(
      isAzureLocation(cloudAccount.defaultLocation),
      "The default location of the cloud account is not a valid Azure location",
    );
    const logger = getLogger(["gen", "env"]);
    const authorizationManagementClient = new AuthorizationManagementClient(
      this.#credential,
      cloudAccount.id,
    );
    const subscriptionScope = `/subscriptions/${cloudAccount.id}`;
    const containerAppsListSecretsRoleId =
      await this.#getCustomRoleDefinitionId(
        authorizationManagementClient,
        subscriptionScope,
        containerAppsListSecretsRoleName,
      );

    // Register required resource providers before creating any resources
    await this.#registerProviders(cloudAccount.id);

    const resourceManagementClient = new ResourceManagementClient(
      this.#credential,
      cloudAccount.id,
    );

    const short = {
      env: getEnvironmentShort(name),
      location: locationShort[cloudAccount.defaultLocation],
    };

    const resourceGroupName: BootstrapperResourceGroupName = `${prefix}-${short.env}-${short.location}-common-rg-01`;

    const parameters = {
      location: cloudAccount.defaultLocation,
      tags: {
        CreatedBy: "DX CLI",
        Environment: name,
        ...tags,
      },
    };

    await resourceManagementClient.resourceGroups.createOrUpdate(
      resourceGroupName,
      parameters,
    );

    logger.debug(
      "Created resource group {resourceGroupName} in subscription {subscriptionId}",
      { resourceGroupName, subscriptionId: cloudAccount.id },
    );

    try {
      const identityName: BootstrapperIdentityName = `${prefix}-${short.env}-${short.location}-bootstrap-id-01`;
      const ciIdentityName: BootstrapperIdentityName = `${prefix}-${short.env}-${short.location}-bootstrap-ci-id-01`;

      const msiClient = new ManagedServiceIdentityClient(
        this.#credential,
        cloudAccount.id,
      );

      const [cdIdentity, ciIdentity] = await Promise.all([
        this.#createBootstrapperIdentity({
          cloudAccountId: cloudAccount.id,
          identityName,
          msiClient,
          parameters,
          resourceGroupName,
        }),
        this.#createBootstrapperIdentity({
          cloudAccountId: cloudAccount.id,
          identityName: ciIdentityName,
          msiClient,
          parameters,
          resourceGroupName,
        }),
      ]);

      const subscriptionClient = new SubscriptionClient(this.#credential);
      const subscription = await subscriptionClient.subscriptions.get(
        cloudAccount.id,
      );
      assert.ok(subscription.tenantId, "Subscription tenant ID is undefined");
      const tenantId = subscription.tenantId;

      await Promise.all([
        this.#assignBootstrapperRoles({
          authorizationManagementClient,
          cloudAccountId: cloudAccount.id,
          identity: cdIdentity,
          roleDefinitionIds: bootstrapIdentityRoleDefinitionIds,
          scope: subscriptionScope,
        }),
        this.#assignBootstrapperRoles({
          authorizationManagementClient,
          cloudAccountId: cloudAccount.id,
          identity: ciIdentity,
          roleDefinitionIds: [
            ...bootstrapCiIdentityRoleDefinitionIds,
            containerAppsListSecretsRoleId,
          ],
          scope: subscriptionScope,
        }),
      ]);

      await this.#configureBootstrapperGitHubEnvironments({
        cdIdentityClientId: cdIdentity.clientId,
        cdIdentityName: cdIdentity.name,
        ciIdentityClientId: ciIdentity.clientId,
        ciIdentityName: ciIdentity.name,
        cloudAccountId: cloudAccount.id,
        github,
        gitHubService,
        msiClient,
        name,
        resourceGroupName,
        runnerAppCredentials,
        tenantId,
      });

      const keyVaultName = await this.#createCommonKeyVault({
        cloudAccount,
        name,
        prefix,
        resourceGroupName,
        shortEnv: short.env,
        shortLocation: short.location,
        tags,
        tenantId,
      });

      await this.#storeRunnerAppSecrets({
        cloudAccountId: cloudAccount.id,
        keyVaultName,
        runnerAppCredentials,
      });
    } catch (cause) {
      throw new Error("Failed to initialize cloud account", { cause });
    }
  }

  async isInitialized(
    cloudAccountId: CloudAccount["id"],
    { name, prefix }: EnvironmentId,
  ): Promise<boolean> {
    const allLocations = Object.values(locationShort).join("|");
    const shortEnv = getEnvironmentShort(name);

    const identityResourceName = `${prefix}-${shortEnv}-(${allLocations})-bootstrap-id-(0[1-9]|[1-9]\\d)`;
    const identityQuery = `resources
             | where type == 'microsoft.managedidentity/userassignedidentities'
             | where name matches regex @'${identityResourceName}'
            `;

    const keyVaultResourceName = `${prefix}-${shortEnv}-(${allLocations})-common-kv-(0[1-9]|[1-9]\\d)`;
    const keyVaultQuery = `resources
             | where type == 'microsoft.keyvault/vaults'
             | where name matches regex @'${keyVaultResourceName}'
            `;

    const [identityResult, keyVaultResult, areProvidersRegistered] =
      await Promise.all([
        this.#resourceGraphClient.resources({
          query: identityQuery,
          subscriptions: [cloudAccountId],
        }),
        this.#resourceGraphClient.resources({
          query: keyVaultQuery,
          subscriptions: [cloudAccountId],
        }),
        this.#areProvidersRegistered(cloudAccountId),
      ]);

    const initialized =
      identityResult.totalRecords > 0 &&
      keyVaultResult.totalRecords > 0 &&
      areProvidersRegistered;

    const logger = getLogger(["gen", "env"]);

    logger.debug("subscription {subscriptionId} initialized: {initialized}", {
      initialized,
      subscriptionId: cloudAccountId,
    });

    return initialized;
  }

  async provisionTerraformBackend(
    cloudAccount: CloudAccount,
    { name, prefix }: EnvironmentId,
    domain: string,
    tags: Record<string, string> = {},
  ): Promise<TerraformBackend> {
    assert.equal(cloudAccount.csp, "azure", "Cloud account must be Azure");
    assert.ok(
      isAzureLocation(cloudAccount.defaultLocation),
      "The default location of the cloud account is not a valid Azure location",
    );

    const logger = getLogger(["gen", "env"]);

    const existingBackend = await this.getTerraformBackend(
      cloudAccount.id,
      { name, prefix },
      domain,
    );
    if (existingBackend) {
      return existingBackend;
    }

    const resourceManagementClient = new ResourceManagementClient(
      this.#credential,
      cloudAccount.id,
    );
    const storageManagementClient = new StorageManagementClient(
      this.#credential,
      cloudAccount.id,
    );
    const parameters = {
      location: cloudAccount.defaultLocation,
      tags: {
        Environment: name,
        ...tags,
      },
    };
    const backend = plannedTerraformBackend(
      cloudAccount,
      { name, prefix },
      domain,
    );
    const { resourceGroupName } = backend;

    const storageProvider =
      await resourceManagementClient.providers.get("Microsoft.Storage");
    if (storageProvider.registrationState !== "Registered") {
      await resourceManagementClient.providers.register("Microsoft.Storage");
    }

    await resourceManagementClient.resourceGroups.createOrUpdate(
      resourceGroupName,
      parameters,
    );

    const storageAccount =
      await storageManagementClient.storageAccounts.beginCreateAndWait(
        resourceGroupName,
        backend.storageAccountName,
        {
          kind: "StorageV2",
          sku: {
            name: "Standard_LRS",
            tier: "Standard",
          },
          ...parameters,
        },
      );

    assert.ok(storageAccount.name, "Storage account name is undefined");

    logger.debug(
      "Provisioned Terraform state storage account {storageAccountName} in subscription {subscriptionId}",
      {
        storageAccountName: storageAccount.name,
        subscriptionId: cloudAccount.id,
      },
    );

    return terraformBackendSchema.parse({
      containerName: terraformStateContainerName(domain),
      resourceGroupName,
      storageAccountName: storageAccount.name,
      subscriptionId: cloudAccount.id,
      type: "azurerm",
    });
  }

  async storeRunnerAppClientId(
    cloudAccount: CloudAccount,
    environment: EnvironmentId,
    clientId: string,
  ): Promise<void> {
    const keyVaultName = await this.#findCommonKeyVaultName(
      cloudAccount,
      environment,
    );
    if (!keyVaultName) {
      return;
    }
    const secretClient = new SecretClient(
      `https://${keyVaultName}.vault.azure.net/`,
      this.#credential,
    );
    try {
      await secretClient.setSecret(runnerAppSecretNames.clientId, clientId);
    } catch (cause) {
      if (getStatusCode(cause) === 403) {
        getLogger(["gen", "env"]).warn(
          "Cannot save the Runner App Client ID to {keyVaultName}; it may be required again on the next run.",
          { keyVaultName },
        );
        return;
      }
      throw new RunnerAppCredentialsError(
        `Failed to save the Runner App Client ID to ${keyVaultName}.`,
        {
          cause,
        },
      );
    }
  }

  async verifyTerraformBackendReadAccess(
    backend: TerraformBackend,
    key: string,
  ): Promise<void> {
    const storageManagementClient = new StorageManagementClient(
      this.#credential,
      backend.subscriptionId,
    );
    const storageAccount =
      await storageManagementClient.storageAccounts.getProperties(
        backend.resourceGroupName,
        backend.storageAccountName,
      );
    const blobEndpoint = storageAccount.primaryEndpoints?.blob;
    assert.ok(blobEndpoint, "Storage account blob endpoint is undefined");

    const scope = this.#getStateContainerScope(backend);
    const containerClient = new BlobServiceClient(
      blobEndpoint,
      this.#credential,
    ).getContainerClient(backend.containerName);
    try {
      await containerClient.getProperties();
    } catch (cause) {
      throw new Error(
        `The current Azure identity cannot read Terraform state container "${backend.containerName}" at "${scope}". Verify Storage Blob Data Reader access before the first plan.`,
        { cause },
      );
    }

    try {
      await containerClient.getBlockBlobClient(key).getProperties();
    } catch (cause) {
      if (!isStatusCode(cause, 404)) {
        throw new Error(
          `The current Azure identity could not verify access to Terraform state key "${key}" in "${scope}". Verify Storage Blob Data Reader access before the first plan.`,
          { cause },
        );
      }
    }
  }

  async #areProvidersRegistered(subscriptionId: string): Promise<boolean> {
    const client = new ResourceManagementClient(
      this.#credential,
      subscriptionId,
    );
    const results = await Promise.all(
      this.#requiredResourceProviders.map(async (namespace) => {
        const provider = await client.providers.get(namespace);
        return provider.registrationState === "Registered";
      }),
    );
    return results.every(Boolean);
  }

  async #assignBootstrapperRoles({
    authorizationManagementClient,
    cloudAccountId,
    identity,
    roleDefinitionIds,
    scope,
  }: {
    authorizationManagementClient: AuthorizationManagementClient;
    cloudAccountId: CloudAccount["id"];
    identity: BootstrapperIdentity;
    roleDefinitionIds: readonly string[];
    scope: string;
  }): Promise<void> {
    const logger = getLogger(["gen", "env"]);

    await Promise.all(
      roleDefinitionIds.map((roleDefinitionId) =>
        authorizationManagementClient.roleAssignments.create(
          scope,
          this.#createRoleAssignmentName(
            scope,
            identity.principalId,
            roleDefinitionId.split("/").at(-1) ?? roleDefinitionId,
          ),
          {
            principalId: identity.principalId,
            principalType: "ServicePrincipal",
            roleDefinitionId: roleDefinitionId.startsWith("/")
              ? roleDefinitionId
              : this.#createRoleDefinitionResourceId(
                  cloudAccountId,
                  roleDefinitionId,
                ),
          },
        ),
      ),
    );

    logger.debug(
      "Assigned bootstrap roles to identity {identityName} in subscription {subscriptionId}",
      { identityName: identity.name, subscriptionId: cloudAccountId },
    );
  }

  async #configureBootstrapperGitHubEnvironments({
    cdIdentityClientId,
    cdIdentityName,
    ciIdentityClientId,
    ciIdentityName,
    cloudAccountId,
    github,
    gitHubService,
    msiClient,
    name,
    resourceGroupName,
    runnerAppCredentials,
    tenantId,
  }: {
    cdIdentityClientId: string;
    cdIdentityName: string;
    ciIdentityClientId: string;
    ciIdentityName: string;
    cloudAccountId: CloudAccount["id"];
    github: GitHubRepo;
    gitHubService: GitHubService;
    msiClient: ManagedServiceIdentityClient;
    name: EnvironmentId["name"];
    resourceGroupName: BootstrapperResourceGroupName;
    runnerAppCredentials: GitHubAppCredentials;
    tenantId: string;
  }): Promise<void> {
    const logger = getLogger(["gen", "env"]);
    const cdEnvironmentName = `bootstrapper-${name}-cd`;
    const ciEnvironmentName = `bootstrapper-${name}-ci`;
    const environmentIdentities = [
      {
        environmentName: cdEnvironmentName,
        identityClientId: cdIdentityClientId,
        identityName: cdIdentityName,
        runnerAppCredentials,
      },
      {
        environmentName: ciEnvironmentName,
        identityClientId: ciIdentityClientId,
        identityName: ciIdentityName,
        runnerAppCredentials,
      },
    ];

    // Include a repository-derived suffix so different repositories can share
    // the same bootstrap identity without overwriting each other's OIDC trust.
    await Promise.all(
      environmentIdentities.map(({ environmentName, identityName }) =>
        msiClient.federatedIdentityCredentials.createOrUpdate(
          resourceGroupName,
          identityName,
          this.#createFederatedCredentialName({
            github,
            githubEnvironmentName: environmentName,
          }),
          {
            audiences: ["api://AzureADTokenExchange"],
            issuer: "https://token.actions.githubusercontent.com",
            subject: `repo:${github.owner}/${github.repo}:environment:${environmentName}`,
          },
        ),
      ),
    );

    if (github.ownerId !== undefined && github.repoId !== undefined) {
      // GitHub emits immutable subject claims embedding the numeric owner and
      // repository IDs for repositories created or renamed after 2026-07-15.
      // Azure matches the subject as an exact string, so an extra credential
      // with the immutable format is created next to the name-based one, which
      // keeps working for older repositories.
      await Promise.all(
        environmentIdentities.map(({ environmentName, identityName }) =>
          msiClient.federatedIdentityCredentials.createOrUpdate(
            resourceGroupName,
            identityName,
            `${this.#createFederatedCredentialName({
              github,
              githubEnvironmentName: environmentName,
            })}-immutable`,
            {
              audiences: ["api://AzureADTokenExchange"],
              issuer: "https://token.actions.githubusercontent.com",
              subject: `repo:${github.owner}@${github.ownerId}/${github.repo}@${github.repoId}:environment:${environmentName}`,
            },
          ),
        ),
      );
    }

    logger.debug(
      "Configured bootstrapper federated identity credentials in subscription {subscriptionId}",
      { subscriptionId: cloudAccountId },
    );

    await Promise.all(
      environmentIdentities.map(
        ({ environmentName, identityClientId, runnerAppCredentials }) =>
          this.#storeBootstrapperEnvironmentSecrets({
            cloudAccountId,
            github,
            githubEnvironmentName: environmentName,
            gitHubService,
            identityClientId,
            runnerAppCredentials,
            tenantId,
          }),
      ),
    );
  }

  async #createBootstrapperIdentity({
    cloudAccountId,
    identityName,
    msiClient,
    parameters,
    resourceGroupName,
  }: {
    cloudAccountId: CloudAccount["id"];
    identityName: BootstrapperIdentityName;
    msiClient: ManagedServiceIdentityClient;
    parameters: BootstrapperIdentityParameters;
    resourceGroupName: BootstrapperResourceGroupName;
  }): Promise<BootstrapperIdentity> {
    const logger = getLogger(["gen", "env"]);
    const identity = await msiClient.userAssignedIdentities.createOrUpdate(
      resourceGroupName,
      identityName,
      parameters,
    );

    assert.ok(
      identity.principalId,
      "Managed identity principal ID is undefined",
    );
    assert.ok(identity.clientId, "Managed identity client ID is undefined");

    logger.debug(
      "Created identity {identityName} in subscription {subscriptionId}",
      { identityName, subscriptionId: cloudAccountId },
    );

    return {
      clientId: identity.clientId,
      name: identityName,
      principalId: identity.principalId,
    };
  }

  async #createCommonKeyVault({
    cloudAccount,
    name,
    prefix,
    resourceGroupName,
    shortEnv,
    shortLocation,
    tags,
    tenantId,
  }: {
    cloudAccount: CloudAccount;
    name: EnvironmentId["name"];
    prefix: string;
    resourceGroupName: BootstrapperResourceGroupName;
    shortEnv: string;
    shortLocation: string;
    tags: Record<string, string>;
    tenantId: string;
  }): Promise<string> {
    const logger = getLogger(["gen", "env"]);

    const kvClient = new KeyVaultManagementClient(
      this.#credential,
      cloudAccount.id,
    );

    const keyVaultName = `${prefix}-${shortEnv}-${shortLocation}-common-kv-01`;
    const secretsProtectionEnabled = shortEnv === "p";

    const result = await kvClient.vaults.checkNameAvailability({
      name: keyVaultName,
      type: "Microsoft.KeyVault/vaults",
    });

    await kvClient.vaults.beginCreateOrUpdateAndWait(
      resourceGroupName,
      keyVaultName,
      {
        location: cloudAccount.defaultLocation,
        properties: {
          createMode: result.nameAvailable ? "default" : "recover",
          enabledForDiskEncryption: true,
          enablePurgeProtection: secretsProtectionEnabled ? true : undefined,
          enableRbacAuthorization: true,
          sku: {
            family: "A",
            name: "standard",
          },
          softDeleteRetentionInDays: secretsProtectionEnabled ? 14 : 7,
          tenantId,
        },
        tags: {
          Environment: name,
          ...tags,
        },
      },
    );

    logger.debug(
      "Created key vault {keyVaultName} in subscription {subscriptionId}",
      { keyVaultName, subscriptionId: cloudAccount.id },
    );

    return keyVaultName;
  }

  #createFederatedCredentialName({
    github,
    githubEnvironmentName,
  }: {
    github: GitHubRepo;
    githubEnvironmentName: string;
  }): string {
    const repoName = github.repo.replaceAll(/[^a-zA-Z0-9-]/g, "-");

    return `${repoName}-${githubEnvironmentName}`;
  }

  #createRoleAssignmentName(
    scope: string,
    principalId: string,
    roleDefinitionId: string,
  ): string {
    const hash = createHash("sha256")
      .update(`${scope}:${principalId}:${roleDefinitionId}`)
      .digest("hex");

    return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(
      12,
      16,
    )}-${hash.slice(16, 20)}-${hash.slice(20, 32)}`;
  }

  #createRoleDefinitionResourceId(
    subscriptionId: string,
    roleDefinitionId: string,
  ): string {
    return `/subscriptions/${subscriptionId}/providers/Microsoft.Authorization/roleDefinitions/${roleDefinitionId}`;
  }

  async #ensureStateContainer(
    storageManagementClient: StorageManagementClient,
    backend: TerraformBackend,
  ): Promise<void> {
    const { containerName, resourceGroupName, storageAccountName } = backend;
    try {
      await storageManagementClient.blobContainers.get(
        resourceGroupName,
        storageAccountName,
        containerName,
      );
      return;
    } catch (cause) {
      if (!isStatusCode(cause, 404)) {
        throw cause;
      }
    }

    try {
      await storageManagementClient.blobContainers.create(
        resourceGroupName,
        storageAccountName,
        containerName,
        { publicAccess: "None" },
      );
    } catch (cause) {
      if (!isStatusCode(cause, 409)) {
        throw new Error(
          `Failed to create Terraform state container "${containerName}".`,
          { cause },
        );
      }

      await storageManagementClient.blobContainers.get(
        resourceGroupName,
        storageAccountName,
        containerName,
      );
    }
  }

  async #ensureStateContainerContributor({
    authorizationManagementClient,
    backend,
    principalIds,
    userId,
  }: {
    authorizationManagementClient: AuthorizationManagementClient;
    backend: TerraformBackend;
    principalIds: Set<string>;
    userId: string;
  }): Promise<void> {
    const scope = this.#getStateContainerScope(backend);
    const hasContributor = async (): Promise<boolean> => {
      for await (const assignment of authorizationManagementClient.roleAssignments.listForScope(
        scope,
      )) {
        const roleDefinitionId = assignment.roleDefinitionId
          ?.split("/")
          .at(-1)
          ?.toLowerCase();
        if (
          assignment.principalId &&
          principalIds.has(assignment.principalId) &&
          roleDefinitionId === stateContainerRoleDefinitionId
        ) {
          return true;
        }
      }
      return false;
    };

    if (await hasContributor()) {
      return;
    }

    try {
      await authorizationManagementClient.roleAssignments.create(
        scope,
        this.#createRoleAssignmentName(
          scope,
          userId,
          stateContainerRoleDefinitionId,
        ),
        {
          principalId: userId,
          principalType: "User",
          roleDefinitionId: this.#createRoleDefinitionResourceId(
            backend.subscriptionId,
            stateContainerRoleDefinitionId,
          ),
        },
      );
    } catch (cause) {
      if (!isStatusCode(cause, 409) || !(await hasContributor())) {
        throw new Error(
          `Failed to assign Storage Blob Data Contributor on "${backend.containerName}" to the current user.`,
          { cause },
        );
      }
    }
  }

  async #findCommonKeyVaultName(
    cloudAccount: CloudAccount,
    environment: EnvironmentId,
  ): Promise<string | undefined> {
    assert.equal(cloudAccount.csp, "azure", "Cloud account must be Azure");
    const pattern = JSON.stringify(getCommonKeyVaultNamePattern(environment));
    const result = await this.#resourceGraphClient.resources({
      query: `resources
        | where type == 'microsoft.keyvault/vaults'
        | where name matches regex ${pattern}
        | project name
        | take 2`,
      subscriptions: [cloudAccount.id],
    });
    const vaults = z
      .array(z.object({ name: z.string().regex(/^[a-z0-9-]{3,24}$/i) }))
      .parse(result.data);

    if (vaults.length > 1) {
      throw new RunnerAppCredentialsError(
        `Multiple common Key Vaults match environment "${environment.name}" in subscription ${cloudAccount.id}.`,
      );
    }
    if (vaults.length === 0) {
      getLogger(["gen", "env"]).warn(
        "No common Key Vault found for {environmentName} in subscription {subscriptionId}; provide Runner App credentials manually.",
        { environmentName: environment.name, subscriptionId: cloudAccount.id },
      );
      return undefined;
    }
    return vaults[0].name;
  }

  async #getBootstrapperIdentity({
    cloudAccountId,
    identityName,
    msiClient,
    resourceGroupName,
  }: {
    cloudAccountId: CloudAccount["id"];
    identityName: BootstrapperIdentityName;
    msiClient: ManagedServiceIdentityClient;
    resourceGroupName: BootstrapperResourceGroupName;
  }): Promise<Pick<BootstrapperIdentity, "clientId" | "name">> {
    const logger = getLogger(["gen", "env"]);
    const identity = await msiClient.userAssignedIdentities.get(
      resourceGroupName,
      identityName,
    );

    assert.ok(identity.clientId, "Managed identity client ID is undefined");

    logger.debug(
      "Read identity {identityName} in subscription {subscriptionId}",
      { identityName, subscriptionId: cloudAccountId },
    );

    return {
      clientId: identity.clientId,
      name: identityName,
    };
  }

  async #getCurrentPrincipalIds(): Promise<{
    principalIds: Set<string>;
    userId: string;
  }> {
    // Create Graph client with custom auth provider that fetches fresh tokens
    const graphClient = Client.init({
      authProvider: async (done) => {
        try {
          const tokenResponse = await this.#credential.getToken(
            "https://graph.microsoft.com/.default",
          );
          if (!tokenResponse) {
            done(
              new Error("Failed to acquire token for Microsoft Graph"),
              null,
            );
            return;
          }
          done(null, tokenResponse.token);
        } catch (error) {
          done(error as Error, null);
        }
      },
    });

    // Get current user's info
    const meResponse = await graphClient.api("/me").get();
    const me = graphUserResponseSchema.parse(meResponse);
    const userObjectId = me.id;

    // Get all group memberships (transitive - includes nested groups)
    const groupIds: string[] = [];
    let nextLink: string | undefined = "/me/transitiveMemberOf?$select=id";

    while (nextLink) {
      const rawResponse = await graphClient.api(nextLink).get();
      const response = graphGroupMembershipResponseSchema.parse(rawResponse);
      for (const item of response.value) {
        groupIds.push(item.id);
      }
      nextLink = response["@odata.nextLink"];
    }

    // All principal IDs to check (user + all groups)
    return {
      principalIds: new Set([userObjectId, ...groupIds]),
      userId: userObjectId,
    };
  }

  async #getCustomRoleDefinitionId(
    authorizationManagementClient: AuthorizationManagementClient,
    scope: string,
    roleName: string,
  ): Promise<string> {
    const matches = [];
    for await (const role of authorizationManagementClient.roleDefinitions.list(
      scope,
      { filter: `roleName eq '${roleName}'` },
    )) {
      if (role.roleName === roleName && role.roleType === "CustomRole") {
        matches.push(role);
      }
    }

    if (matches.length !== 1) {
      throw new Error(
        `Expected exactly one custom role "${roleName}" available at "${scope}"; found ${matches.length}.`,
      );
    }

    const id = matches[0].id;
    if (
      !id ||
      !/\/providers\/Microsoft\.Authorization\/roleDefinitions\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(
        id,
      )
    ) {
      throw new Error(`Custom role "${roleName}" has an invalid resource ID.`);
    }
    return id;
  }

  #getStateContainerScope(backend: TerraformBackend): string {
    return `/subscriptions/${backend.subscriptionId}/resourceGroups/${backend.resourceGroupName}/providers/Microsoft.Storage/storageAccounts/${backend.storageAccountName}/blobServices/default/containers/${backend.containerName}`;
  }

  async #registerProviders(subscriptionId: string): Promise<void> {
    const logger = getLogger(["dx-cli", "register-providers"]);
    const client = new ResourceManagementClient(
      this.#credential,
      subscriptionId,
    );

    logger.info(
      "Registering {count} resource providers on subscription {subscriptionId}",
      { count: this.#requiredResourceProviders.length, subscriptionId },
    );

    await Promise.all(
      this.#requiredResourceProviders.map(async (namespace) => {
        await client.providers.register(namespace);
        logger.debug("Registered provider {namespace}", { namespace });
      }),
    );

    logger.info(
      "All resource providers registered on subscription {subscriptionId}",
      { subscriptionId },
    );
  }

  async #storeBootstrapperEnvironmentSecrets({
    cloudAccountId,
    github,
    githubEnvironmentName,
    gitHubService,
    identityClientId,
    runnerAppCredentials,
    tenantId,
  }: {
    cloudAccountId: string;
    github: GitHubRepo;
    githubEnvironmentName: string;
    gitHubService: GitHubService;
    identityClientId: string;
    runnerAppCredentials?: GitHubAppCredentials;
    tenantId: string;
  }): Promise<void> {
    const logger = getLogger(["gen", "env"]);

    const commonSecrets = [
      { secretName: "ARM_CLIENT_ID", secretValue: identityClientId },
      { secretName: "ARM_TENANT_ID", secretValue: tenantId },
      { secretName: "ARM_SUBSCRIPTION_ID", secretValue: cloudAccountId },
    ];
    const releaseSecrets = runnerAppCredentials
      ? [
          {
            secretName: "GH_APP_CLIENT_ID",
            secretValue: runnerAppCredentials.clientId,
          },
          {
            secretName: "GH_APP_INSTALLATION_ID",
            secretValue: runnerAppCredentials.installationId,
          },
          {
            secretName: "GH_APP_KEY",
            secretValue: runnerAppCredentials.key.trimEnd(),
          },
        ]
      : [];

    await Promise.all(
      [...commonSecrets, ...releaseSecrets].map(({ secretName, secretValue }) =>
        gitHubService.createOrUpdateEnvironmentSecret({
          environmentName: githubEnvironmentName,
          owner: github.owner,
          repo: github.repo,
          secretName,
          secretValue,
        }),
      ),
    );

    logger.debug("Set GitHub environment secrets for {environmentName}", {
      environmentName: githubEnvironmentName,
      subscriptionId: cloudAccountId,
    });
  }

  async #storeRunnerAppSecrets({
    cloudAccountId,
    keyVaultName,
    runnerAppCredentials,
  }: {
    cloudAccountId: string;
    keyVaultName: string;
    runnerAppCredentials: GitHubAppCredentials;
  }): Promise<void> {
    const logger = getLogger(["gen", "env"]);

    await this.#waitForKeyVaultDnsResolution({
      cloudAccountId,
      keyVaultName,
    });

    const secretClient = new SecretClient(
      `https://${keyVaultName}.vault.azure.net/`,
      this.#credential,
    );

    await Promise.all([
      secretClient.setSecret(runnerAppSecretNames.id, runnerAppCredentials.id),
      secretClient.setSecret(
        runnerAppSecretNames.clientId,
        runnerAppCredentials.clientId,
      ),
      secretClient.setSecret(
        runnerAppSecretNames.installationId,
        runnerAppCredentials.installationId,
      ),
      secretClient.setSecret(
        runnerAppSecretNames.key,
        runnerAppCredentials.key.trimEnd(), // strip trailing newlines from PEM keys
      ),
    ]);

    logger.debug(
      "Created secrets in key vault {keyVaultName} in subscription {subscriptionId}",
      { keyVaultName, subscriptionId: cloudAccountId },
    );
  }

  async #verifyStateContainerAccess(
    blobEndpoint: string,
    containerName: string,
  ): Promise<void> {
    const containerClient = new BlobServiceClient(
      blobEndpoint,
      this.#credential,
    ).getContainerClient(containerName);
    const blobClient = containerClient.getBlockBlobClient(
      `.dx-state-access-check-${randomUUID()}`,
    );
    const leaseClient = blobClient.getBlobLeaseClient();
    let blobCreated = false;
    let leaseAcquired = false;

    const cleanup = async (cause: unknown): Promise<void> => {
      const errors: unknown[] = [];
      if (leaseAcquired) {
        try {
          await leaseClient.releaseLease();
          leaseAcquired = false;
        } catch (cause) {
          errors.push(cause);
        }
      }
      if (blobCreated) {
        try {
          await blobClient.deleteIfExists();
          blobCreated = false;
        } catch (cause) {
          errors.push(cause);
        }
      }
      if (errors.length > 0) {
        throw new AggregateError(
          [cause, ...errors],
          `Terraform state access probe cleanup failed for "${containerName}".`,
          { cause },
        );
      }
    };

    let lastForbiddenError: unknown;

    for (let attempt = 0; attempt < stateAccessMaxAttempts; attempt += 1) {
      try {
        if (!blobCreated) {
          await blobClient.uploadData(new Uint8Array());
          blobCreated = true;
        }
        await leaseClient.acquireLease(15);
        leaseAcquired = true;
        await leaseClient.releaseLease();
        leaseAcquired = false;
        await blobClient.deleteIfExists();
        blobCreated = false;
        return;
      } catch (cause) {
        if (!isStatusCode(cause, 403)) {
          await cleanup(cause);
          throw new Error(
            `Failed to verify Terraform state access for container "${containerName}".`,
            { cause },
          );
        }

        lastForbiddenError = cause;
        if (leaseAcquired) {
          await cleanup(cause);
        }
        if (attempt < stateAccessMaxAttempts - 1) {
          await sleep(stateAccessRetryDelayMs);
        }
      }
    }

    await cleanup(lastForbiddenError);

    throw new Error(
      `The current user cannot write and lock state in "${containerName}" after waiting for Azure role assignment propagation. Verify the container-level Storage Blob Data Contributor grant and retry.`,
      { cause: lastForbiddenError },
    );
  }

  async #waitForKeyVaultDnsResolution({
    cloudAccountId,
    keyVaultName,
  }: {
    cloudAccountId: CloudAccount["id"];
    keyVaultName: string;
  }): Promise<void> {
    const logger = getLogger(["gen", "env"]);
    const hostname = `${keyVaultName}.vault.azure.net`;

    // Azure can report the vault as created before its public DNS name is ready.
    // Wait here so writing runner app secrets does not fail with ENOTFOUND.
    for (let attempt = 1; attempt <= keyVaultDnsReadyMaxAttempts; attempt++) {
      try {
        await lookup(hostname);
        return;
      } catch (cause) {
        if (
          !keyVaultDnsErrorSchema.safeParse(cause).success ||
          attempt === keyVaultDnsReadyMaxAttempts
        ) {
          throw new Error(
            `Key vault endpoint '${hostname}' is not resolvable`,
            { cause },
          );
        }

        logger.debug(
          "Waiting for key vault endpoint {hostname} to become resolvable in subscription {subscriptionId}",
          { hostname, subscriptionId: cloudAccountId },
        );
        await sleep(keyVaultDnsReadyRetryDelayMs);
      }
    }
  }
}
