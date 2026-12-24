export interface DiffOp {
  type: 'equal' | 'insert' | 'delete';
  text: string;
}

export interface DiffResult {
  ops: DiffOp[];
  added: number;
  removed: number;
  unchanged: number;
  truncated: boolean;
}

function tokenize(text: string): string[] {
  return text.match(/\s+|[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu) || [];
}

/** Word-level diff using a longest-common-subsequence table. */
export function diffWords(oldText: string, newText: string): DiffResult {
  let a = tokenize(oldText);
  let b = tokenize(newText);
  let truncated = false;
  if (a.length > 2200 || b.length > 2200) {
    truncated = true;
    a = a.slice(0, 2200);
    b = b.slice(0, 2200);
  }
  const n = a.length;
  const m = b.length;
  // Dynamic programming table (Uint32) — 2200² ≈ 19 MB worst case; typical docs are far smaller.
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
    }
  }
  const raw: DiffOp[] = [];
  let i = 0;
  let j = 0;
  const push = (type: DiffOp['type'], text: string) => {
    const last = raw[raw.length - 1];
    if (last && last.type === type) last.text += text;
    else raw.push({ type, text });
  };
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push('equal', a[i]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      push('delete', a[i]);
      i++;
    } else {
      push('insert', b[j]);
      j++;
    }
  }
  while (i < n) push('delete', a[i++]);
  while (j < m) push('insert', b[j++]);

  // Merge tiny equal islands between edits into readable hunks.
  const ops: DiffOp[] = [];
  for (const op of raw) {
    if (op.type === 'equal' && op.text.trim().length < 3 && ops.length && ops[ops.length - 1].type !== 'equal') {
      // keep as equal chunk; readability is fine
    }
    ops.push(op);
  }
  let added = 0;
  let removed = 0;
  let unchanged = 0;
  for (const op of ops) {
    const count = tokenize(op.text).filter((t) => t.trim()).length;
    if (op.type === 'insert') added += count;
    else if (op.type === 'delete') removed += count;
    else unchanged += count;
  }
  return { ops, added, removed, unchanged, truncated };
}

export interface DiffHunk {
  index: number;
  ops: DiffOp[];
}

/** Group the diff into hunks with a little context around changes. */
export function diffHunks(result: DiffResult, contextChars = 90): DiffHunk[] {
  const hunks: DiffHunk[] = [];
  const ops = result.ops;
  let current: DiffOp[] = [];
  let pendingEqual = '';
  let hasChange = false;
  let hunkIndex = 0;
  const flush = () => {
    if (hasChange && current.length) {
      hunks.push({ index: hunkIndex++, ops: current });
    }
    current = [];
    pendingEqual = '';
    hasChange = false;
  };
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (op.type === 'equal') {
      if (hasChange) {
        // Include some context after a change; close hunk when context is long.
        const tail = op.text;
        if (tail.length > contextChars * 2) {
          current.push({ type: 'equal', text: `${tail.slice(0, contextChars)}…` });
          flush();
          pendingEqual = `…${tail.slice(-contextChars)}`;
        } else {
          current.push(op);
        }
      } else {
        pendingEqual += op.text;
        if (pendingEqual.length > contextChars) pendingEqual = `…${pendingEqual.slice(-contextChars)}`;
      }
    } else {
      if (!hasChange) {
        if (pendingEqual) current.push({ type: 'equal', text: pendingEqual });
        pendingEqual = '';
        hasChange = true;
      }
      current.push(op);
    }
  }
  flush();
  return hunks;
}
