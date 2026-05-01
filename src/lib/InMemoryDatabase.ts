import type { CrudInterface, Database, DataTypes, OmitId, Table } from "brackets-manager";

type TableEntry = { id: number | string; [key: string]: unknown };

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((entry) => cloneValue(entry)) as T;
  }

  if (value && typeof value === "object") {
    const clone: Record<string, unknown> = {};

    for (const [key, entry] of Object.entries(value)) {
      clone[key] = cloneValue(entry);
    }

    return clone as T;
  }

  return value;
}

export class InMemoryDatabase implements CrudInterface {
  private data: Record<Table, TableEntry[]> = {
    participant: [],
    stage: [],
    group: [],
    round: [],
    match: [],
    match_game: []
  };

  setData(data: Database) {
    this.data = cloneValue(data as unknown as Record<Table, TableEntry[]>);
  }

  reset() {
    this.data = {
      participant: [],
      stage: [],
      group: [],
      round: [],
      match: [],
      match_game: []
    };
  }

  insert<T extends Table>(table: T, value: OmitId<DataTypes[T]>): Promise<number>;
  insert<T extends Table>(table: T, values: OmitId<DataTypes[T]>[]): Promise<boolean>;
  insert<T extends Table>(table: T, values: OmitId<DataTypes[T]> | OmitId<DataTypes[T]>[]) {
    let id = this.data[table].length > 0 ? Number(this.data[table][this.data[table].length - 1].id) + 1 : 0;

    if (!Array.isArray(values)) {
      this.data[table].push({ ...cloneValue(values), id } as TableEntry);
      return Promise.resolve(id);
    }

    for (const value of values) {
      this.data[table].push({ ...cloneValue(value), id } as TableEntry);
      id += 1;
    }

    return Promise.resolve(true);
  }

  select<T extends Table>(table: T): Promise<Array<DataTypes[T]> | null>;
  select<T extends Table>(table: T, id: DataTypes[T]["id"]): Promise<DataTypes[T] | null>;
  select<T extends Table>(table: T, filter: Partial<DataTypes[T]>): Promise<Array<DataTypes[T]> | null>;
  select<T extends Table>(table: T, filter?: DataTypes[T]["id"] | Partial<DataTypes[T]>) {
    if (filter === undefined) {
      return Promise.resolve(cloneValue(this.data[table]) as unknown as Array<DataTypes[T]>);
    }

    if (typeof filter === "number" || typeof filter === "string") {
      const entry = this.data[table].find((item) => item.id === filter) ?? null;
      return Promise.resolve(cloneValue(entry) as unknown as DataTypes[T] | null);
    }

    return Promise.resolve(
      cloneValue(this.data[table].filter((entry) => matchesFilter(entry, filter as Record<string, unknown>))) as unknown as Array<DataTypes[T]>
    );
  }

  update<T extends Table>(table: T, id: DataTypes[T]["id"], value: DataTypes[T]): Promise<boolean>;
  update<T extends Table>(table: T, filter: Partial<DataTypes[T]>, value: Partial<DataTypes[T]>): Promise<boolean>;
  update<T extends Table>(table: T, filter: DataTypes[T]["id"] | Partial<DataTypes[T]>, value: Partial<DataTypes[T]>) {
    if (typeof filter === "number" || typeof filter === "string") {
      const index = this.getEntityIndexById(table, filter);
      this.data[table][index] = cloneValue(value) as TableEntry;
      return Promise.resolve(true);
    }

    for (const entry of this.data[table]) {
      if (matchesFilter(entry, filter as Record<string, unknown>)) {
        mergeIntoEntry(entry, value as Record<string, unknown>);
      }
    }

    return Promise.resolve(true);
  }

  delete<T extends Table>(table: T): Promise<boolean>;
  delete<T extends Table>(table: T, filter: Partial<DataTypes[T]>): Promise<boolean>;
  delete<T extends Table>(table: T, filter?: Partial<DataTypes[T]>) {
    if (!filter) {
      this.data[table] = [];
      return Promise.resolve(true);
    }

    this.data[table] = this.data[table].filter((entry) => !matchesFilter(entry, filter as Record<string, unknown>));
    return Promise.resolve(true);
  }

  private getEntityIndexById(table: Table, id: number | string) {
    const index = this.data[table].findIndex((entry) => entry.id === id);

    if (index === -1) {
      throw new Error(`Entity in ${table} with id ${id} not found.`);
    }

    return index;
  }
}

function matchesFilter(entry: TableEntry, filter: Record<string, unknown>) {
  return Object.entries(filter).every(([key, value]) => entry[key] === value);
}

function mergeIntoEntry(target: TableEntry, patch: Record<string, unknown>) {
  for (const [key, value] of Object.entries(patch)) {
    const current = target[key];

    if (isPlainObject(current) && isPlainObject(value)) {
      mergeIntoEntry(current as TableEntry, value);
      continue;
    }

    target[key] = cloneValue(value);
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
