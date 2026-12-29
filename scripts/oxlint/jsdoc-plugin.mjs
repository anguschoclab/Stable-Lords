/**
 * Local oxlint plugin: exported declarations need a JSDoc block.
 *
 * Oxlint has no built-in equivalent of `jsdoc/require-jsdoc`. This covers
 * exported functions, function-valued consts, classes, their methods, type
 * aliases and interfaces.
 */

const isFunctionValue = (node) =>
  node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';

/** Names a top-level statement declares. */
function declaredNames(statement) {
  if (statement.type === 'VariableDeclaration') return statement.declarations.map((d) => d.id.name);
  return statement.id ? [statement.id.name] : [];
}

/** Names exported separately from their declaration (`export { a }`, `export default a`). */
function collectExportedNames(program) {
  const names = new Set();
  for (const stmt of program.body) {
    if (stmt.type === 'ExportNamedDeclaration' && !stmt.declaration && !stmt.source) {
      for (const spec of stmt.specifiers) names.add(spec.local.name);
    } else if (stmt.type === 'ExportDefaultDeclaration' && stmt.declaration.type === 'Identifier') {
      names.add(stmt.declaration.name);
    }
  }
  return names;
}

const requireJsdoc = {
  meta: { type: 'suggestion' },
  create(context) {
    const { sourceCode } = context;
    const localDeclarations = new Map();
    const checked = new Set();
    // Overloaded functions are documented once, on a signature.
    const documentedOverloads = new Set();

    const hasJsdoc = (node) =>
      sourceCode
        .getCommentsBefore(node)
        .some((comment) => comment.type === 'Block' && comment.value.startsWith('*'));

    const report = (node) => context.report({ node, message: 'Missing JSDoc comment.' });

    /** `owner` is the node the doc block sits above (the `export` statement when there is one). */
    function check(declaration, owner) {
      if (!declaration) return;
      switch (declaration.type) {
        case 'FunctionDeclaration':
          if (!hasJsdoc(owner) && !documentedOverloads.has(declaration.id?.name)) {
            report(declaration);
          }
          break;
        case 'TSTypeAliasDeclaration':
        case 'TSInterfaceDeclaration':
          if (!hasJsdoc(owner)) report(declaration);
          break;
        case 'ClassDeclaration':
          if (!hasJsdoc(owner)) report(declaration);
          checkMembers(declaration.body.body);
          break;
        case 'VariableDeclaration':
          for (const { init } of declaration.declarations) {
            if (isFunctionValue(init)) {
              if (!hasJsdoc(owner) && !hasJsdoc(init)) report(init);
            } else {
              checkValue(init);
            }
          }
          break;
        default:
          if (isFunctionValue(declaration) && !hasJsdoc(owner)) report(declaration);
      }
    }

    function checkMembers(members) {
      for (const member of members) {
        const isMethod =
          member.type === 'MethodDefinition' ||
          (member.type === 'PropertyDefinition' && isFunctionValue(member.value));
        if (isMethod && member.accessibility !== 'private' && !hasJsdoc(member)) report(member);
      }
    }

    /**
     * Functions reachable through an exported object literal, including
     * local functions it references by name. Quoted keys are lookup-table
     * entries rather than API members, so they are left alone.
     */
    function checkValue(node) {
      if (node?.type === 'ObjectExpression') {
        for (const property of node.properties) {
          if (property.type !== 'Property' || property.key.type === 'Literal') continue;
          if (isFunctionValue(property.value)) {
            if (!hasJsdoc(property)) report(property);
          } else if (property.value.type === 'Identifier') {
            const local = localDeclarations.get(property.value.name);
            if (local) checkOnce(local, local);
          } else {
            checkValue(property.value);
          }
        }
      }
    }

    function checkOnce(declaration, owner) {
      if (checked.has(declaration)) return;
      checked.add(declaration);
      check(declaration, owner);
    }

    return {
      Program(program) {
        const exportedNames = collectExportedNames(program);
        const exports = [];
        for (const stmt of program.body) {
          const signature = stmt.declaration ?? stmt;
          if (signature.type === 'TSDeclareFunction' && hasJsdoc(stmt)) {
            documentedOverloads.add(signature.id?.name);
          }
          if (stmt.type === 'ExportNamedDeclaration' || stmt.type === 'ExportDefaultDeclaration') {
            if (stmt.declaration) exports.push([stmt.declaration, stmt]);
            continue;
          }
          for (const name of declaredNames(stmt)) {
            localDeclarations.set(name, stmt);
            if (exportedNames.has(name)) exports.push([stmt, stmt]);
          }
        }
        for (const [declaration, owner] of exports) checkOnce(declaration, owner);
      },
    };
  },
};

export default {
  meta: { name: 'stable-lords' },
  rules: { 'require-jsdoc': requireJsdoc },
};
