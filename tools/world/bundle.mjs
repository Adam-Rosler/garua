// esbuild settings the offline tools and tests share: runtime modules run in Node, "file?url" imports become the path of the file
import fs from 'node:fs'; import path from 'node:path';
export const urls = { name: 'url', setup(b) { b.onResolve({ filter: /\?url$/ }, a => ({ path: path.resolve(a.resolveDir, a.path.slice(0, -4)), namespace: 'url' })); b.onLoad({ filter: /.*/, namespace: 'url' }, a => ({ contents: `export default ${JSON.stringify(a.path)}`, loader: 'js' })); } };
