"use client";
import { useState, type ReactNode } from "react";
import { Button } from "@components/ui/button";

type Props<T> = {
  title: string;
  name: string;
  example: unknown;
  instructions: string;
  action: string;
  calculate: (input: unknown) => T;
  children: (result: T) => ReactNode;
  help: string;
};

export default function FantasyScenario<T>({
  title,
  name,
  example,
  instructions,
  action,
  calculate,
  children,
  help,
}: Props<T>) {
  const sample = () => JSON.stringify(example, null, 2);
  const [input, set] = useState(sample);
  const [result, show] = useState<T | null>(null);
  const [invalid, warn] = useState(false);
  function update(value: string) {
    set(value);
    show(null);
    warn(false);
  }
  return (
    <details className="space-y-3 rounded-md border p-3">
      <summary className="cursor-pointer font-semibold">{title}</summary>
      <p>{instructions}</p>
      <p className="text-sm text-muted-foreground">
        Example values use your IDs. Replace them with your own data.
        Calculations stay in this tab and leave the imported league unchanged.
      </p>
      <label className="block">
        {name} JSON
        <textarea
          value={input}
          maxLength={200000}
          onChange={(e) => update(e.target.value)}
          rows={8}
          className="block w-full rounded border bg-card p-2 font-mono text-xs"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={() => {
            try {
              if (input.length > 200000) throw Error();
              show(calculate(JSON.parse(input)));
              warn(false);
            } catch {
              show(null);
              warn(true);
            }
          }}
        >
          {action}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => update(sample())}
        >
          Reset {name.toLowerCase()} example
        </Button>
      </div>
      {invalid && <p role="alert">{help}</p>}
      {result !== null && children(result)}
    </details>
  );
}
