export interface CommandControl {
  getAttribute?: (name: string) => string | null;
}

export interface CommandRoute {
  ids?: readonly string[];
  prefixes?: readonly string[];
  allowWhileBusy?: boolean;
  run: (name: string, control?: CommandControl) => unknown | Promise<unknown>;
}

interface RegistryOptions {
  commands: readonly CommandRoute[];
  isBusy: () => boolean;
  onDisabled: (control: CommandControl) => void;
}

type ContextRoute<Context> = Omit<CommandRoute, 'run'> & {
  run: (context: Context, name: string, control?: CommandControl) => unknown | Promise<unknown>;
};

export function bindCommandContext<Context>(
  routes: readonly ContextRoute<Context>[],
  context: Context,
): CommandRoute[] {
  return routes.map(({ run, ...route }) => ({ ...route, run: (name, control) => run(context, name, control) }));
}

export function createCommandRegistry({ commands, isBusy, onDisabled }: RegistryOptions) {
  const exact = new Map<string, CommandRoute>();
  const prefixes = new Map<string, CommandRoute>();

  function register(index: Map<string, CommandRoute>, keys: readonly string[], command: CommandRoute) {
    for (const key of keys) {
      if (!key || index.has(key)) throw Error('Dubbele of lege opdrachtregistratie: ' + key);
      index.set(key, command);
    }
  }

  for (const command of commands) {
    register(exact, command.ids ?? [], command);
    register(prefixes, command.prefixes ?? [], command);
  }
  // A specific route such as notes-step: takes precedence over notes-.
  const orderedPrefixes = [...prefixes].sort(([first], [second]) => second.length - first.length);

  function resolve(name: string) {
    return exact.get(name) ?? orderedPrefixes.find(([prefix]) => name.startsWith(prefix))?.[1];
  }

  return {
    has: (name: string) => Boolean(resolve(name)),
    async run(name: string, control?: CommandControl) {
      if (control?.getAttribute?.('aria-disabled') === 'true') {
        onDisabled(control);
        return;
      }
      const command = resolve(name);
      if (!command || (isBusy() && !command.allowWhileBusy)) return;
      await command.run(name, control);
    },
  };
}
