import { registerComponents } from './components';
import { esm } from './esm';

/** Builds the panel's React bundle ahead of time (used by the Dockerfile), so startup stays fast. */
async function main() {
  const { default: AdminJS, ComponentLoader } = await esm('adminjs');
  const componentLoader = new ComponentLoader();
  registerComponents(componentLoader);
  await new AdminJS({ componentLoader }).initialize();
  console.log('Admin panel bundle built.');
}
main().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
