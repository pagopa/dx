package provider

import (
	"regexp"
	"testing"

	"github.com/hashicorp/terraform-plugin-testing/helper/resource"
	"github.com/hashicorp/terraform-plugin-testing/knownvalue"
	"github.com/hashicorp/terraform-plugin-testing/statecheck"
	"github.com/hashicorp/terraform-plugin-testing/tfversion"
)

func TestResourceNameFunction_Known(t *testing.T) {
	t.Parallel()

	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						domain = "test",
						environment = "d",
						location = "itn",
						name = "example",
						resource_type = "subnet",
						instance_number = 1
					})
        }
        `,
				ConfigStateChecks: []statecheck.StateCheck{
					statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact("dx-d-itn-test-example-snet-01")),
				},
			},
		},
	})
}

func TestResourceNameFunction_KnownAlternative(t *testing.T) {
	t.Parallel()

	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						domain = "test",
						env_short = "d",
						location = "itn",
						app_name = "example",
						resource_type = "subnet",
						instance_number = "01"
					})
        }
        `,
				ConfigStateChecks: []statecheck.StateCheck{
					statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact("dx-d-itn-test-example-snet-01")),
				},
			},
		},
	})
}

func TestResourceNameFunction_InvalidLocation(t *testing.T) {
	t.Parallel()
	// Test to verify the error when location is invalid
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						domain = "test",
						environment = "d",
						location = "usa", // Invalid location
						name = "example",
						resource_type = "subnet",
						instance_number = 5
					})
        }
        `,
				ExpectError: regexp.MustCompile(`Location must be one of:`),
			},
		},
	})
}

func TestResourceNameFunction_InvalidInstanceNumber(t *testing.T) {
	t.Parallel()
	// Test to verify the error when instance number is outside the allowed range
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						domain = "test",
						environment = "d",
						location = "itn",
						name = "example",
						resource_type = "subnet",
						instance_number = 100 // Out of range number
					})
        }
        `,
				ExpectError: regexp.MustCompile("Instance must be between 1 and 99"),
			},
		},
	})
}

func TestResourceNameFunction_InvalidResourceType(t *testing.T) {
	t.Parallel()
	// Test to verify the error when resource type is invalid
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						domain = "test",
						environment = "d",
						location = "itn",
						name = "example",
						resource_type = "invalid_type", // Invalid type
						instance_number = 1
					})
        }
        `,
				ExpectError: regexp.MustCompile("resource 'invalid_type' not found"),
			},
		},
	})
}

func TestResourceNameFunction_MissingConfiguration(t *testing.T) {
	t.Parallel()
	// Test to verify the error when required configurations are missing
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({}) // Empty configuration
        }
        `,
				ExpectError: regexp.MustCompile("Missing key in input"),
			},
		},
	})
}

func TestResourceNameFunction_WithoutDomain(t *testing.T) {
	t.Parallel()
	// Test to verify resource name generation without domain
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						environment = "d",
						location = "weu",
						name = "example",
						resource_type = "app_service",
						instance_number = "1"
					})
        }
        `,
				ConfigStateChecks: []statecheck.StateCheck{
					statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact("dx-d-weu-example-app-01")),
				},
			},
		},
	})
}

func TestResourceNameFunction_StorageAccountSpecialHandling(t *testing.T) {
	t.Parallel()
	// Test to verify storage account naming removes dashes
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						environment = "p",
						location = "westeurope",
						name = "example",
						resource_type = "storage_account",
						instance_number = "5"
					})
        }
        `,
				ConfigStateChecks: []statecheck.StateCheck{
					statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact("dxpweuexamplest05")),
				},
			},
		},
	})
}

func TestResourceNameFunction_FunctionStorageAccountSpecialHandling(t *testing.T) {
	t.Parallel()
	// Test to verify function storage account naming removes dashes
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						environment = "u",
						location = "itn",
						name = "myfunction",
						resource_type = "function_storage_account",
						instance_number = "2"
					})
        }
        `,
				ConfigStateChecks: []statecheck.StateCheck{
					statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact("dxuitnmyfunctionstfn02")),
				},
			},
		},
	})
}

func TestResourceNameFunction_AllEnvironments(t *testing.T) {
	t.Parallel()
	// Test all valid environments: d, u, p
	testCases := []struct {
		environment string
		expected    string
	}{
		{"d", "dx-d-weu-test-vm-01"},
		{"u", "dx-u-weu-test-vm-01"},
		{"p", "dx-p-weu-test-vm-01"},
	}

	for _, tc := range testCases {
		t.Run("environment_"+tc.environment, func(t *testing.T) {
			resource.UnitTest(t, resource.TestCase{
				TerraformVersionChecks: []tfversion.TerraformVersionCheck{
					tfversion.SkipBelow(tfversion.Version1_8_0),
				},
				ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
				Steps: []resource.TestStep{
					{
						Config: `
            output "test" {
              value = provider::dx::resource_name({
								prefix = "dx",
								environment = "` + tc.environment + `",
								location = "weu",
								name = "test",
								resource_type = "virtual_machine",
								instance_number = "1"
							})
            }
            `,
						ConfigStateChecks: []statecheck.StateCheck{
							statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact(tc.expected)),
						},
					},
				},
			})
		})
	}
}

func TestResourceNameFunction_AllLocations(t *testing.T) {
	t.Parallel()
	// Test all valid location mappings
	testCases := []struct {
		location string
		expected string
	}{
		{"weu", "dx-d-weu-test-vm-01"},
		{"westeurope", "dx-d-weu-test-vm-01"},
		{"itn", "dx-d-itn-test-vm-01"},
		{"italynorth", "dx-d-itn-test-vm-01"},
	}

	for _, tc := range testCases {
		t.Run("location_"+tc.location, func(t *testing.T) {
			resource.UnitTest(t, resource.TestCase{
				TerraformVersionChecks: []tfversion.TerraformVersionCheck{
					tfversion.SkipBelow(tfversion.Version1_8_0),
				},
				ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
				Steps: []resource.TestStep{
					{
						Config: `
            output "test" {
              value = provider::dx::resource_name({
								prefix = "dx",
								environment = "d",
								location = "` + tc.location + `",
								name = "test",
								resource_type = "virtual_machine",
								instance_number = "1"
							})
            }
            `,
						ConfigStateChecks: []statecheck.StateCheck{
							statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact(tc.expected)),
						},
					},
				},
			})
		})
	}
}

func TestResourceNameFunction_NewResourceTypes(t *testing.T) {
	t.Parallel()
	// Test some of the newly added resource types
	testCases := []struct {
		resourceType string
		abbreviation string
	}{
		{"container_app_job", "caj"},
		{"dns_forwarding_ruleset", "dnsfrs"},
		{"dns_private_resolver", "dnspr"},
		{"key_vault_private_endpoint", "kv-pep"},
		{"ai_search", "srch"},
		{"load_testing", "lt"},
		{"monitor_alert_sbns_active", "sbns-act-ma"},
		{"monitor_alert_sbns_dlq", "sbns-dlq-ma"},
	}

	for _, tc := range testCases {
		t.Run("resource_type_"+tc.resourceType, func(t *testing.T) {
			expectedName := "dx-d-weu-test-" + tc.abbreviation + "-01"
			resource.UnitTest(t, resource.TestCase{
				TerraformVersionChecks: []tfversion.TerraformVersionCheck{
					tfversion.SkipBelow(tfversion.Version1_8_0),
				},
				ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
				Steps: []resource.TestStep{
					{
						Config: `
            output "test" {
              value = provider::dx::resource_name({
								prefix = "dx",
								environment = "d",
								location = "weu",
								name = "test",
								resource_type = "` + tc.resourceType + `",
								instance_number = "1"
							})
            }
            `,
						ConfigStateChecks: []statecheck.StateCheck{
							statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact(expectedName)),
						},
					},
				},
			})
		})
	}
}

func TestResourceNameFunction_AllSupportedLocations(t *testing.T) {
	t.Parallel()
	// Short codes and full region names from the location conversion functions are supported.
	testCases := []struct {
		location string
		expected string
	}{
		{"gwc", "dx-d-gwc-test-vm-01"},
		{"germanycentral", "dx-d-gwc-test-vm-01"},
		{"itn", "dx-d-itn-test-vm-01"},
		{"italynorth", "dx-d-itn-test-vm-01"},
		{"neu", "dx-d-neu-test-vm-01"},
		{"northeurope", "dx-d-neu-test-vm-01"},
		{"spc", "dx-d-spc-test-vm-01"},
		{"spaincentral", "dx-d-spc-test-vm-01"},
		{"swc", "dx-d-swc-test-vm-01"},
		{"swedencentral", "dx-d-swc-test-vm-01"},
		{"weu", "dx-d-weu-test-vm-01"},
		{"westeurope", "dx-d-weu-test-vm-01"},
	}

	for _, tc := range testCases {
		t.Run("location_"+tc.location, func(t *testing.T) {
			resource.UnitTest(t, resource.TestCase{
				TerraformVersionChecks: []tfversion.TerraformVersionCheck{
					tfversion.SkipBelow(tfversion.Version1_8_0),
				},
				ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
				Steps: []resource.TestStep{
					{
						Config: `
            output "test" {
              value = provider::dx::resource_name({
								prefix = "dx",
								environment = "d",
								location = "` + tc.location + `",
								name = "test",
								resource_type = "virtual_machine",
								instance_number = "1"
							})
            }
            `,
						ConfigStateChecks: []statecheck.StateCheck{
							statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact(tc.expected)),
						},
					},
				},
			})
		})
	}
}

func TestResourceNameFunction_ContainerRegistry(t *testing.T) {
	t.Parallel()

	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
            output "registry" {
              value = provider::dx::resource_name({
								prefix = "dx",
								environment = "u",
								location = "italynorth",
								domain = "core",
								app_name = "shared-images",
								resource_type = "container_registry",
								instance_number = "01"
							})
            }

            output "private_endpoint" {
              value = provider::dx::resource_name({
								prefix = "dx",
								environment = "u",
								location = "itn",
								domain = "core",
								app_name = "shared-images",
								resource_type = "container_registry_private_endpoint",
								instance_number = "01"
							})
            }
            `,
				ConfigStateChecks: []statecheck.StateCheck{
					statecheck.ExpectKnownOutputValue("registry", knownvalue.StringExact("dxuitncoresharedimagescr01")),
					statecheck.ExpectKnownOutputValue("private_endpoint", knownvalue.StringExact("dx-u-itn-core-shared-images-cr-pep-01")),
				},
			},
		},
	})
}

func TestResourceNameFunction_ManagedRedisUsesDistinctAbbreviation(t *testing.T) {
	t.Parallel()

	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
            output "managed" {
              value = provider::dx::resource_name({
								prefix = "dx",
								environment = "d",
								location = "weu",
								name = "cache",
								resource_type = "managed_redis",
								instance_number = "1"
							})
            }

            output "legacy" {
              value = provider::dx::resource_name({
								prefix = "dx",
								environment = "d",
								location = "weu",
								name = "cache",
								resource_type = "redis_cache",
								instance_number = "1"
							})
            }
            `,
				ConfigStateChecks: []statecheck.StateCheck{
					statecheck.ExpectKnownOutputValue("managed", knownvalue.StringExact("dx-d-weu-cache-amr-01")),
					statecheck.ExpectKnownOutputValue("legacy", knownvalue.StringExact("dx-d-weu-cache-redis-01")),
				},
			},
		},
	})
}

func TestResourceNameFunction_InvalidEnvironment(t *testing.T) {
	t.Parallel()
	// Test invalid environment values
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						environment = "invalid",
						location = "weu",
						name = "test",
						resource_type = "virtual_machine",
						instance_number = "1"
					})
        }
        `,
				ExpectError: regexp.MustCompile(`Environment must be\s+'d', 'u' or 'p'`),
			},
		},
	})
}

func TestResourceNameFunction_InvalidPrefix(t *testing.T) {
	t.Parallel()
	// Test invalid prefix lengths
	testCases := []struct {
		prefix      string
		description string
	}{
		{"x", "too short"},
		{"toolong", "too long"},
	}

	for _, tc := range testCases {
		t.Run("prefix_"+tc.prefix+"_"+tc.description, func(t *testing.T) {
			resource.UnitTest(t, resource.TestCase{
				TerraformVersionChecks: []tfversion.TerraformVersionCheck{
					tfversion.SkipBelow(tfversion.Version1_8_0),
				},
				ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
				Steps: []resource.TestStep{
					{
						Config: `
            output "test" {
              value = provider::dx::resource_name({
								prefix = "` + tc.prefix + `",
								environment = "d",
								location = "weu",
								name = "test",
								resource_type = "virtual_machine",
								instance_number = "1"
							})
            }
            `,
						ExpectError: regexp.MustCompile(`Prefix must be between[\s\n]*2[\s\n]*and[\s\n]*4[\s\n]*characters long`),
					},
				},
			})
		})
	}
}

func TestResourceNameFunction_InvalidInstanceNumberString(t *testing.T) {
	t.Parallel()
	// Test invalid instance number (not a valid integer)
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						environment = "d",
						location = "weu",
						name = "test",
						resource_type = "virtual_machine",
						instance_number = "abc"
					})
        }
        `,
				ExpectError: regexp.MustCompile(`The instance_number\s+must be a valid integer`),
			},
		},
	})
}

func TestResourceNameFunction_WithoutName(t *testing.T) {
	t.Parallel()
	// Test resource name generation without name (only abbreviation)
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						environment = "d",
						location = "weu",
						resource_type = "virtual_machine",
						instance_number = "1"
					})
        }
        `,
				ConfigStateChecks: []statecheck.StateCheck{
					statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact("dx-d-weu-vm-01")),
				},
			},
		},
	})
}

func TestResourceNameFunction_InvalidKey(t *testing.T) {
	t.Parallel()
	// Test invalid key in configuration
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						environment = "d",
						location = "weu",
						name = "test",
						resource_type = "virtual_machine",
						instance_number = "1",
						invalid_key = "should_not_be_here"
					})
        }
        `,
				ExpectError: regexp.MustCompile(`Invalid key in input\.\s+The key 'invalid_key' is not allowed`),
			},
		},
	})
}

func TestResourceNameFunction_InstanceNumberPadding(t *testing.T) {
	t.Parallel()
	// Test instance number padding with leading zeros
	testCases := []struct {
		instanceNumber string
		expected       string
	}{
		{"1", "dx-d-weu-test-vm-01"},
		{"9", "dx-d-weu-test-vm-09"},
		{"10", "dx-d-weu-test-vm-10"},
		{"99", "dx-d-weu-test-vm-99"},
	}

	for _, tc := range testCases {
		t.Run("instance_"+tc.instanceNumber, func(t *testing.T) {
			resource.UnitTest(t, resource.TestCase{
				TerraformVersionChecks: []tfversion.TerraformVersionCheck{
					tfversion.SkipBelow(tfversion.Version1_8_0),
				},
				ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
				Steps: []resource.TestStep{
					{
						Config: `
            output "test" {
              value = provider::dx::resource_name({
								prefix = "dx",
								environment = "d",
								location = "weu",
								name = "test",
								resource_type = "virtual_machine",
								instance_number = "` + tc.instanceNumber + `"
							})
            }
            `,
						ConfigStateChecks: []statecheck.StateCheck{
							statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact(tc.expected)),
						},
					},
				},
			})
		})
	}
}

func TestResourceNameFunction_DomainHandling(t *testing.T) {
	t.Parallel()
	// Test domain inclusion in resource name
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						domain = "payments",
						environment = "p",
						location = "italynorth",
						name = "processor",
						resource_type = "function_app",
						instance_number = "3"
					})
        }
        `,
				ConfigStateChecks: []statecheck.StateCheck{
					statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact("dx-p-itn-payments-processor-func-03")),
				},
			},
		},
	})
}

func TestResourceNameFunction_LongerPrefixes(t *testing.T) {
	t.Parallel()
	// Test prefix lengths from 2 to 4 characters
	testCases := []struct {
		prefix   string
		expected string
	}{
		{"dx", "dx-d-weu-test-vm-01"},
		{"abc", "abc-d-weu-test-vm-01"},
		{"test", "test-d-weu-test-vm-01"},
	}

	for _, tc := range testCases {
		t.Run("prefix_"+tc.prefix, func(t *testing.T) {
			resource.UnitTest(t, resource.TestCase{
				TerraformVersionChecks: []tfversion.TerraformVersionCheck{
					tfversion.SkipBelow(tfversion.Version1_8_0),
				},
				ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
				Steps: []resource.TestStep{
					{
						Config: `
            output "test" {
              value = provider::dx::resource_name({
								prefix = "` + tc.prefix + `",
								environment = "d",
								location = "weu",
								name = "test",
								resource_type = "virtual_machine",
								instance_number = "1"
							})
            }
            `,
						ConfigStateChecks: []statecheck.StateCheck{
							statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact(tc.expected)),
						},
					},
				},
			})
		})
	}
}

func TestResourceNameFunction_DomainSameAsName(t *testing.T) {
	t.Parallel()
	// Test that domain cannot be the same as name
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						domain = "test",
						environment = "d",
						location = "weu",
						name = "test",
						resource_type = "virtual_machine",
						instance_number = "1"
					})
        }
        `,
				ExpectError: regexp.MustCompile(`Resource domain cannot[\s\n]+be the same as the resource name`),
			},
		},
	})
}

func TestResourceNameFunction_NameMatchesAbbreviation(t *testing.T) {
	t.Parallel()
	// Test that name cannot be the same as abbreviation
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						environment = "d",
						location = "weu",
						name = "kv",
						resource_type = "key_vault",
						instance_number = "1"
					})
        }
        `,
				ExpectError: regexp.MustCompile(`Resource name cannot[\s\n]+be part of the resource abbreviation`),
			},
		},
	})
}

func TestResourceNameFunction_NameMatchesCompositeAbbreviation(t *testing.T) {
	t.Parallel()
	// Test that name cannot match the prefix of a composite abbreviation (e.g., cosno in cosno-pep)
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						environment = "d",
						location = "weu",
						name = "cosno",
						resource_type = "cosmos_private_endpoint",
						instance_number = "1"
					})
        }
        `,
				ExpectError: regexp.MustCompile(`Resource name cannot[\s\n]+be part of the resource abbreviation`),
			},
		},
	})
}

func TestResourceNameFunction_NameIsBareAbbreviationPrefix(t *testing.T) {
	t.Parallel()
	// Regression test: name="cdn" with cdn_frontdoor_route (abbr="cdnr") must NOT be rejected.
	// "cdn" is a bare string prefix of "cdnr" but they are not separated by "-", so there is
	// no redundancy and the name should be accepted.
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "iw",
						environment = "p",
						location = "itn",
						name = "cdn",
						resource_type = "cdn_frontdoor_route",
						instance_number = "1"
					})
        }
        `,
				Check: resource.ComposeAggregateTestCheckFunc(
					resource.TestCheckOutput("test", "iw-p-itn-cdn-cdnr-01"),
				),
			},
		},
	})
}

func TestResourceNameFunction_DomainMatchesCompositeAbbreviation(t *testing.T) {
	t.Parallel()
	// Test that domain cannot match the prefix of a composite abbreviation
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						domain = "psql",
						environment = "d",
						location = "weu",
						name = "database",
						resource_type = "postgre_private_endpoint",
						instance_number = "1"
					})
        }
        `,
				ExpectError: regexp.MustCompile(`Resource domain cannot[\s\n]+be part of the resource abbreviation`),
			},
		},
	})
}

func TestResourceNameFunction_CaseInsensitiveLocation(t *testing.T) {
	t.Parallel()
	// Test that location is case insensitive
	testCases := []struct {
		location string
		expected string
	}{
		{"WEU", "dx-d-weu-test-vm-01"},
		{"WeU", "dx-d-weu-test-vm-01"},
		{"WESTEUROPE", "dx-d-weu-test-vm-01"},
		{"WestEurope", "dx-d-weu-test-vm-01"},
		{"ITN", "dx-d-itn-test-vm-01"},
		{"ITALYNORTH", "dx-d-itn-test-vm-01"},
	}

	for _, tc := range testCases {
		t.Run("case_insensitive_"+tc.location, func(t *testing.T) {
			resource.UnitTest(t, resource.TestCase{
				TerraformVersionChecks: []tfversion.TerraformVersionCheck{
					tfversion.SkipBelow(tfversion.Version1_8_0),
				},
				ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
				Steps: []resource.TestStep{
					{
						Config: `
            output "test" {
              value = provider::dx::resource_name({
								prefix = "dx",
								environment = "d",
								location = "` + tc.location + `",
								name = "test",
								resource_type = "virtual_machine",
								instance_number = "1"
							})
            }
            `,
						ConfigStateChecks: []statecheck.StateCheck{
							statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact(tc.expected)),
						},
					},
				},
			})
		})
	}
}

func TestResourceNameFunction_BothEnvironmentAndEnvShort(t *testing.T) {
	t.Parallel()
	// Test that providing both environment and env_short causes an error
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						environment = "d",
						env_short = "d",
						location = "weu",
						name = "test",
						resource_type = "virtual_machine",
						instance_number = "1"
					})
        }
        `,
				ExpectError: regexp.MustCompile(`'environment' and 'env_short' are mutually exclusive`),
			},
		},
	})
}

func TestResourceNameFunction_BothNameAndAppName(t *testing.T) {
	t.Parallel()
	// Test that providing both name and app_name causes an error
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						environment = "d",
						location = "weu",
						name = "test",
						app_name = "myapp",
						resource_type = "virtual_machine",
						instance_number = "1"
					})
        }
        `,
				ExpectError: regexp.MustCompile(`'name' and 'app_name' are mutually exclusive`),
			},
		},
	})
}

func TestResourceNameFunction_MissingEnvironmentAndEnvShort(t *testing.T) {
	t.Parallel()
	// Test that not providing either environment or env_short causes an error
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						location = "weu",
						name = "test",
						resource_type = "virtual_machine",
						instance_number = "1"
					})
        }
        `,
				ExpectError: regexp.MustCompile(`Missing required[\s\n]+configuration key: either 'environment' or 'env_short' must be provided`),
			},
		},
	})
}

func TestResourceNameFunction_ManagedRedisPrivateEndpoint(t *testing.T) {
	t.Parallel()
	// managed_redis_private_endpoint must produce the amr-pep abbreviation
	resource.UnitTest(t, resource.TestCase{
		TerraformVersionChecks: []tfversion.TerraformVersionCheck{
			tfversion.SkipBelow(tfversion.Version1_8_0),
		},
		ProtoV6ProviderFactories: testAccProtoV6ProviderFactories,
		Steps: []resource.TestStep{
			{
				Config: `
        output "test" {
          value = provider::dx::resource_name({
						prefix = "dx",
						environment = "d",
						location = "itn",
						name = "cache",
						resource_type = "managed_redis_private_endpoint",
						instance_number = "1"
					})
        }
        `,
				ConfigStateChecks: []statecheck.StateCheck{
					statecheck.ExpectKnownOutputValue("test", knownvalue.StringExact("dx-d-itn-cache-amr-pep-01")),
				},
			},
		},
	})
}
