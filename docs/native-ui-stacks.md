# Native UI: stack operations

`ui/sdk.ts` mirrors the Vessel host contract in
`web-src/core/native-extensions/sdk.ts`. Native UI calls host operations
through `props.invoke` or, for Compose stacks, through `props.compose`. Every
call is checked against the grants an administrator approved for this exact
package digest.

## Read and update existing stacks (`props.invoke`)

| Operation | Grant | What it does |
| --- | --- | --- |
| `stacks.network.read` | `stacks.network.read` | Networks and workloads of one stack. |
| `stacks.traffic.read` | `stacks.traffic.read` | Traefik routers, services and counters. |
| `stacks.delivery.read` | `stacks.delivery.read` | Delivery snapshot: sources, revisions, images, automation. |
| `stacks.gitops.sync` | `stacks.gitops.sync` | Syncs a Git stack. |
| `stacks.images.read` | `stacks.images.read` | Running image references and digests. |
| `stacks.images.update` | `stacks.images.update` | Pulls newer digests and redeploys; pinned services are skipped. |
| `stacks.images.configure` | `stacks.images.configure` | Image update automation and its webhook. |
| `stacks.labels.read` | `stacks.labels.read` | Labels under the approved prefixes (Vessel-HQ#403). |

## Create and update Compose stacks (`props.compose`)

Requires a Vessel host that has the Compose deploy capability
(TheModCraft-TMC/Vessel-HQ#403).

> **Close to root.** Writing a Compose stack lets the extension run containers
> on the host. Vessel limits what the file may contain, but administrators
> should approve this grant only for extensions they trust as much as a person
> with shell access.

```json
{ "capability": "stacks.compose.deploy", "environmentIds": [1], "labelPrefixes": ["example."], "publishPorts": false }
{ "capability": "stacks.labels.read", "environmentIds": [1], "ownedStacks": true, "labelPrefixes": ["example."] }
{ "capability": "stacks.images.read", "environmentIds": [1], "ownedStacks": true }
```

| Call | Host operation | What it does |
| --- | --- | --- |
| `compose.plan(input)` | `stacks.compose.validate` | Checks the file and returns the host summary, without writing. |
| `compose.deploy(input)` | `stacks.compose.deploy` | Plans, opens Vessel's review dialog, then creates or updates the stack. Resolves `undefined` on cancel. |
| `compose.ownedStacks()` | `stacks.compose.owned` | Stacks this extension created and the environments it may deploy to. |
| `compose.readLabels(target)` | `stacks.labels.read` | Labels under the approved prefixes, with each workload's state. |
| `compose.readImages(target)` | `stacks.images.read` | Running image references and digests. |

Rules the host enforces:

- An extension updates only stacks it created. It never replaces another stack.
  `ownedStacks: true` limits `stacks.delivery.read`, `stacks.images.read` and
  `stacks.labels.read` to those stacks.
- The file must fit Vessel's Compose profile, which refuses anything not on its
  allow list: privileged and host options, devices, bind mounts, `build`,
  unknown keys, labels outside `labelPrefixes`, and published ports unless
  `publishPorts` is granted.
- Declare every variable the file uses. One without a value stays unset and uses
  the file's default, unless the file requires it with `${NAME:?...}`. Mark
  secrets with `secret: true` and leave their value out: Vessel's dialog asks
  the administrator for them, and the extension never sees them. On updates a
  variable sent without a value keeps the stored one.
- A stack never reuses a Docker volume or network it did not create.
- Updates need the `version` from the last plan, so a stack that changed in
  between is refused.
- At most 6 writes per minute per extension. Every write is in the Activity log,
  without values.

Refusals answer `400` (file or variables), `403` (scope or owner), `409`
(collision, changed stack, Git stack, deployment running) or `429`.

## Minimal page

```tsx
import type { NativeExtensionPageProps } from '@/core/native-extensions/sdk';

const file = [
  'services:',
  '  web:',
  '    image: nginx:1.29-alpine',
  '    environment:',
  "      API_TOKEN: '${API_TOKEN:?required}'",
].join('\n');

export default function Deploy({ compose }: NativeExtensionPageProps) {
  // Missing when the package has no stacks.compose.deploy grant.
  if (!compose) return <p>This extension may not deploy stacks.</p>;
  const host = compose;
  async function deploy() {
    const result = await host.deploy({
      environmentId: 1,
      name: 'example-app',
      stackFileContent: file,
      // No value: Vessel's dialog asks the administrator for it.
      env: [{ name: 'API_TOKEN', secret: true }],
    });
    if (result) console.info('Accepted stack', result.stackId);
  }
  return <button onClick={deploy}>Deploy</button>;
}
```
