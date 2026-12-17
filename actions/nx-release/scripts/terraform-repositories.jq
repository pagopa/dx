# Match the repository names used by @pagopa/nx-terraform's publisher.
.graph.nodes as $nodes
| [$projects | split(",")[] | ($nodes[.].data // error("Missing Nx project: \(.)"))
   | .root as $root | .targets["nx-release-publish"]
   | select(.executor == "@pagopa/nx-terraform:publish")
   | .options + (if .defaultConfiguration then .configurations[.defaultConfiguration] else null end)
   | select(.useGitHubAppAuthentication == true)
   | ((.projectRoot // error("Missing Terraform publisher projectRoot"))
      | split("{projectRoot}") | join($root)
      | gsub("\\\\"; "/") | sub("/+$"; "") | split("/") | last | gsub("_"; "-")) as $module
   | {owner: .githubOwner, repo: "terraform-\(.provider // error("Missing provider"))-\($module)"}]
| unique
| if length == 0 then empty
  elif (map(.owner) | unique | length) != 1 then error("Terraform modules must share one GitHub owner")
  elif length > 500 then error("A GitHub App token supports at most 500 repositories")
  elif any(.[]; (.owner | test("^[a-zA-Z0-9-]+\\z") | not) or (.repo | test("^[a-zA-Z0-9._-]+\\z") | not))
    then error("Invalid Terraform repository or owner")
  else "owner=\(.[0].owner)\nrepositories=\(map(.repo) | join(","))" end
