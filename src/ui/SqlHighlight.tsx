import { memo, useMemo } from 'react';

type TokenKind =
  | 'plain'
  | 'keyword'
  | 'type'
  | 'string'
  | 'identifier'
  | 'number'
  | 'comment'
  | 'punctuation';

interface SqlToken {
  kind: TokenKind;
  text: string;
}

const KEYWORDS = new Set([
  'ABORT',
  'ACTION',
  'ADD',
  'AFTER',
  'ALL',
  'ALTER',
  'ALWAYS',
  'ANALYZE',
  'AND',
  'AS',
  'ASC',
  'ATTACH',
  'AUTOINCREMENT',
  'BEFORE',
  'BEGIN',
  'BETWEEN',
  'BY',
  'CASCADE',
  'CASE',
  'CAST',
  'CHECK',
  'COLLATE',
  'COLUMN',
  'COMMIT',
  'CONFLICT',
  'CONSTRAINT',
  'CREATE',
  'CROSS',
  'CURRENT',
  'CURRENT_DATE',
  'CURRENT_TIME',
  'CURRENT_TIMESTAMP',
  'DATABASE',
  'DEFAULT',
  'DEFERRABLE',
  'DEFERRED',
  'DELETE',
  'DESC',
  'DETACH',
  'DISTINCT',
  'DO',
  'DROP',
  'EACH',
  'ELSE',
  'END',
  'ESCAPE',
  'EXCEPT',
  'EXCLUDE',
  'EXCLUSIVE',
  'EXISTS',
  'EXPLAIN',
  'FAIL',
  'FILTER',
  'FIRST',
  'FOLLOWING',
  'FOR',
  'FOREIGN',
  'FROM',
  'FULL',
  'GENERATED',
  'GLOB',
  'GROUP',
  'GROUPS',
  'HAVING',
  'IF',
  'IGNORE',
  'IMMEDIATE',
  'IN',
  'INDEX',
  'INDEXED',
  'INITIALLY',
  'INNER',
  'INSERT',
  'INSTEAD',
  'INTERSECT',
  'INTO',
  'IS',
  'ISNULL',
  'JOIN',
  'KEY',
  'LAST',
  'LEFT',
  'LIKE',
  'LIMIT',
  'MATCH',
  'MATERIALIZED',
  'NATURAL',
  'NO',
  'NOT',
  'NOTHING',
  'NOTNULL',
  'NULL',
  'NULLS',
  'OF',
  'OFFSET',
  'ON',
  'OR',
  'ORDER',
  'OTHERS',
  'OUTER',
  'OVER',
  'PARTITION',
  'PLAN',
  'PRAGMA',
  'PRECEDING',
  'PRIMARY',
  'QUERY',
  'RAISE',
  'RANGE',
  'RECURSIVE',
  'REFERENCES',
  'REGEXP',
  'REINDEX',
  'RELEASE',
  'RENAME',
  'REPLACE',
  'RESTRICT',
  'RETURNING',
  'RIGHT',
  'ROLLBACK',
  'ROW',
  'ROWID',
  'ROWS',
  'SAVEPOINT',
  'SELECT',
  'SET',
  'STORED',
  'STRICT',
  'TABLE',
  'TEMP',
  'TEMPORARY',
  'THEN',
  'TIES',
  'TO',
  'TRANSACTION',
  'TRIGGER',
  'UNBOUNDED',
  'UNION',
  'UNIQUE',
  'UPDATE',
  'USING',
  'VACUUM',
  'VALUES',
  'VIEW',
  'VIRTUAL',
  'WHEN',
  'WHERE',
  'WINDOW',
  'WITH',
  'WITHOUT',
]);

const TYPES = new Set([
  'ANY',
  'BIGINT',
  'BLOB',
  'BOOL',
  'BOOLEAN',
  'CHAR',
  'CHARACTER',
  'CLOB',
  'DATE',
  'DATETIME',
  'DEC',
  'DECIMAL',
  'DOUBLE',
  'FLOAT',
  'INT',
  'INT2',
  'INT8',
  'INTEGER',
  'MEDIUMINT',
  'NCHAR',
  'NUMERIC',
  'NVARCHAR',
  'REAL',
  'SMALLINT',
  'TEXT',
  'TIME',
  'TIMESTAMP',
  'TINYINT',
  'UNSIGNED',
  'VARCHAR',
  'VARYING',
]);

const TOKEN_REGEX =
  /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:''|[^'])*')|("(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\])|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|([(),;=.+*<>!/-]+)/g;

function tokenizeSql(sql: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  let lastIndex = 0;

  for (const match of sql.matchAll(TOKEN_REGEX)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ kind: 'plain', text: sql.slice(lastIndex, idx) });
    }

    const full = match[0];
    if (match[1]) {
      tokens.push({ kind: 'comment', text: full });
    } else if (match[2]) {
      tokens.push({ kind: 'string', text: full });
    } else if (match[3]) {
      tokens.push({ kind: 'identifier', text: full });
    } else if (match[4]) {
      tokens.push({ kind: 'number', text: full });
    } else if (match[5]) {
      const upper = full.toUpperCase();
      if (KEYWORDS.has(upper)) {
        tokens.push({ kind: 'keyword', text: full });
      } else if (TYPES.has(upper)) {
        tokens.push({ kind: 'type', text: full });
      } else {
        tokens.push({ kind: 'plain', text: full });
      }
    } else if (match[6]) {
      tokens.push({ kind: 'punctuation', text: full });
    }

    lastIndex = idx + full.length;
  }

  if (lastIndex < sql.length) {
    tokens.push({ kind: 'plain', text: sql.slice(lastIndex) });
  }

  return tokens;
}

const TOKEN_CLASSES: Record<TokenKind, string | undefined> = {
  plain: undefined,
  keyword: 'font-medium text-(--syntax-keyword)',
  type: 'text-(--syntax-type)',
  string: 'text-(--syntax-string)',
  identifier: 'text-text',
  number: 'text-(--syntax-number)',
  comment: 'italic text-(--syntax-comment)',
  punctuation: 'text-(--syntax-punctuation)',
};

interface SqlHighlightProps {
  sql: string;
  className?: string;
}

export const SqlHighlight = memo(function SqlHighlight({
  sql,
  className,
}: SqlHighlightProps) {
  const tokens = useMemo(() => tokenizeSql(sql), [sql]);

  return (
    <code
      className={`border-0 bg-transparent p-0 font-mono ${className ?? ''}`}
    >
      {tokens.map((token, idx) => {
        const cls = TOKEN_CLASSES[token.kind];
        if (!cls) return token.text;
        return (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: static token sequence for read-only SQL snippet
            key={idx}
            className={cls}
          >
            {token.text}
          </span>
        );
      })}
    </code>
  );
});
