/** Native UI receives only host-scoped context and the permission-checked broker. */
export interface StackDetailContext {
  environmentId: number;
  stackId: number;
  stackName: string;
}

export interface ExtensionNote {
  text: string;
  version: number;
}

export interface NativeExtensionStorage {
  read(): Promise<ExtensionNote>;
  write(note: ExtensionNote): Promise<ExtensionNote>;
}

/**
 * One variable of a Compose write. Mark secrets with `secret: true` and leave
 * `value` out: Vessel's own review dialog asks for them, so their values never
 * reach extension code. On an update, a variable without a value keeps the
 * value the stack already stores.
 */
export interface ComposeEnvEntry {
  name: string;
  value?: string;
  secret?: boolean;
  description?: string;
}

export interface ComposeDeployInput {
  environmentId: number;
  /** Set to update a stack this extension created; omit to create one. */
  stackId?: number;
  /** The `version` from the last plan (`compose.plan`), required for updates. */
  version?: string;
  /** Stack name for a new stack. */
  name: string;
  stackFileContent: string;
  env: ComposeEnvEntry[];
}

/** Host-authored review of a Compose write. It never contains variable values. */
export interface ComposePlan {
  mode: 'create' | 'update';
  environmentId: number;
  stackId: number;
  stackName: string;
  version?: string;
  fileDigest: string;
  summary: {
    services: {
      name: string;
      image: string;
      ports: string[];
      volumes: string[];
      labels: string[];
    }[];
    volumes: string[];
    networks: string[];
    variables: string[];
    /** Variables a `?` form needs; the others may stay unset. */
    required: string[];
  };
  variables: {
    name: string;
    referenced: boolean;
    stored: boolean;
    provided: boolean;
  }[];
  missing: string[];
}

export interface ComposeDeployResult {
  accepted: true;
  mode: 'create' | 'update';
  environmentId: number;
  stackId: number;
}

export interface OwnedStacks {
  /** Environments the extension may deploy to. */
  environmentIds: number[];
  stacks: {
    id: number;
    name: string;
    environmentId: number;
    status: number;
    updatedAt: number;
  }[];
}

export interface StackLabels {
  environmentId: number;
  stackId: number;
  workloads: {
    name: string;
    service: string;
    kind: string;
    /** Container state such as `running` or `exited`; `service` for Swarm services. */
    state: string;
    /** Only labels inside the approved prefixes. */
    labels: Record<string, string>;
  }[];
}

/**
 * Compose stack host operations (`stacks.compose.deploy`, `stacks.labels.read`
 * and owned-stack reads). Available on pages and stack actions when granted.
 */
export interface NativeExtensionCompose {
  /** Checks the file with the host and returns its review, without deploying. */
  plan(input: ComposeDeployInput): Promise<ComposePlan>;
  /**
   * Opens Vessel's review dialog. Resolves `undefined` when the administrator
   * cancels. Deployment continues in the background after acceptance.
   */
  deploy(input: ComposeDeployInput): Promise<ComposeDeployResult | undefined>;
  ownedStacks(): Promise<OwnedStacks>;
  readLabels(target: {
    environmentId: number;
    stackId: number;
  }): Promise<StackLabels>;
  readImages(target: {
    environmentId: number;
    stackId: number;
  }): Promise<StackDeliverySnapshot>;
}

/** Props of an `extension.page` component. */
export interface NativeExtensionPageProps {
  storage: NativeExtensionStorage;
  compose?: NativeExtensionCompose;
}

export interface NativeExtensionProps {
  compose?: NativeExtensionCompose;
  watchTraffic?(
    onSnapshot: (snapshot: StackTrafficOverview) => void,
    signal: AbortSignal
  ): Promise<void>;
  storage?: NativeExtensionStorage;
  context: Readonly<StackDetailContext>;
  invoke<T>(
    operation:
      | 'stacks.network.read'
      | 'stacks.traffic.read'
      | 'stacks.delivery.read'
      | 'stacks.gitops.sync'
      | 'stacks.images.read'
      | 'stacks.images.update'
      | 'stacks.images.configure'
      | 'stacks.labels.read',
    input: {
      environmentId: number;
      stackId: number;
      version?: string;
      automation?: {
        version: number;
        enabled: boolean;
        mode: 'monitor-only' | 'automatic';
        intervalMinutes: number;
        /** Write-only webhook target. Omit to keep the stored one, `''` removes it. */
        notifyWebhookUrl?: string;
      };
    }
  ): Promise<T>;
}

export interface StackNetworkOverview {
  stackId: number;
  environmentId: number;
  name: string;
  networks: {
    id: string;
    name: string;
    driver: string;
    scope: string;
    internal: boolean;
  }[];
  workloads: {
    id: string;
    name: string;
    kind: 'container' | 'service';
    state?: string;
    networks: { networkId: string }[];
  }[];
}

export interface StackTrafficOverview extends StackNetworkOverview {
  traffic: {
    collectedAt: string;
    routers: {
      id: string;
      protocol: string;
      workloadId: string;
      rule: string;
      service: string;
      entryPoints: string[];
      middlewares: string[];
      tls: boolean;
    }[];
    services: {
      id: string;
      protocol: string;
      workloadId: string;
      port: number;
      scheme: string;
    }[];
    middlewares: {
      id: string;
      protocol: string;
      workloadId: string;
      types: string[];
      settings: Record<string, string>;
      redacted: boolean;
    }[];
    counters: {
      workloadId: string;
      receivedBytes: string;
      sentBytes: string;
      available: boolean;
      reason: string;
    }[];
    warnings: string[];
  };
}

/**
 * Result of `stacks.images.update`. `nothing-to-update`: only pinned workloads
 * have a newer digest, so nothing was deployed. Refusals are errors (409).
 */
export type StackImageUpdateResult =
  | { accepted: true; environmentId: number; stackId: number }
  | {
      outcome: 'nothing-to-update';
      reason: 'pinned';
      environmentId: number;
      stackId: number;
    };

/** Administrator-only host projection. No credentials, Compose text or environment values. */
export interface StackDeliverySnapshot {
  automation?: {
    version: number;
    enabled: boolean;
    mode: 'monitor-only' | 'automatic';
    intervalMinutes: number;
    environmentId: number;
    stackId: number;
    lastCheck: number;
    lastOutcome: string;
    /** Whether a webhook target is stored. The URL itself is never returned. */
    notifyConfigured?: boolean;
  };
  environmentId: number;
  stackId: number;
  name: string;
  version: string;
  status: number;
  workflowId: number;
  updatedAt: number;
  deployedRevision: string;
  syncStatus: 'unknown' | 'unmanaged' | 'synced' | 'out-of-sync';
  automaticSync: boolean;
  repullOnSync: boolean;
  sources: {
    id: number;
    name: string;
    ref: string;
    path: string;
    desiredRevision: string;
    status: number;
    interval: string;
  }[];
  images: {
    workloadId: string;
    name: string;
    kind: string;
    reference: string;
    /** `pinned`: rolled back on the stack page; updates skip it until it is unpinned. */
    policy: 'manual' | 'monitor-only' | 'excluded' | 'pinned';
    status: string;
  }[];
}
