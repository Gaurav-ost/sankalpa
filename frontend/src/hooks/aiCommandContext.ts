import { createContext, useContext } from 'react';

export type CommandInputMode = 'voice' | 'text';

export interface OpenAiCommandOptions {
  readonly mode?: CommandInputMode | undefined;
  readonly contextHint?: string | undefined;
}

export interface AiCommandContextValue {
  readonly openCommand: (options?: OpenAiCommandOptions) => void;
  readonly cooldownRemainingSecs: number;
  readonly isAiBusy: boolean;
}

export const AiCommandContext = createContext<AiCommandContextValue | null>(null);

export function useAiCommand(): AiCommandContextValue {
  const ctx = useContext(AiCommandContext);
  if (ctx === null) {
    throw new Error('useAiCommand must be used within AiCommandProvider');
  }
  return ctx;
}
