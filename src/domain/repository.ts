export type RepositoryIdentity = {
  identity: string
  host: string
  namespace: string
  name: string
  displayName: string
}

export function repositoryIdentity(value: string): RepositoryIdentity {
  const input = value.trim()
  if (!input) throw new Error("Repository identity must not be empty.")

  let host: string
  let repositoryPath: string
  if (!input.includes("://") && input.split("/").filter(Boolean).length === 2 && !input.includes(":")) {
    host = "github.com"
    repositoryPath = input
  } else if (!input.includes("://") && input.split("/").filter(Boolean).length >= 3 && !input.includes("@")) {
    const [hostPart, ...pathParts] = input.split("/")
    host = hostPart.toLowerCase()
    repositoryPath = pathParts.join("/")
  } else {
    let url: URL
    try {
      if (/^[^@/\s]+@[^:/\s]+:.+$/.test(input)) {
        const [hostPart, ...pathParts] = input.replace(/^[^@]+@/, "").split(":")
        url = new URL(`ssh://${hostPart}/${pathParts.join(":")}`)
      } else {
        url = new URL(input)
      }
    } catch {
      throw new Error(`Invalid repository identity "${value}". Use OWNER/REPO or a repository URL.`)
    }
    host = url.hostname.toLowerCase()
    const port = url.port && !((url.protocol === "https:" && url.port === "443") || (url.protocol === "http:" && url.port === "80"))
      ? `:${url.port}`
      : ""
    host += port
    repositoryPath = url.pathname.replace(/^\/+|\/+$/g, "")
  }

  repositoryPath = repositoryPath.replace(/\.git$/i, "")
  const parts = repositoryPath.split("/").filter(Boolean)
  if (parts.length < 2) {
    throw new Error(`Invalid repository identity "${value}". A namespace and repository name are required.`)
  }
  const name = parts.pop()!
  const namespace = parts.join("/")
  const lowerPath = ["github.com", "gitlab.com", "bitbucket.org"].includes(host.toLowerCase())
  const normalizedNamespace = lowerPath ? namespace.toLowerCase() : namespace
  const normalizedName = lowerPath ? name.toLowerCase() : name
  return {
    identity: `${host.toLowerCase()}/${normalizedNamespace}/${normalizedName}`,
    host,
    namespace,
    name,
    displayName: parts.length === 1 ? `${namespace}/${name}` : `${namespace}/${name}`
  }
}
