import path from 'node:path';

/**
 * Where a build is written. The local-test build (emulator settings, relaxed network policy) goes to its own folder,
 * so the folder that gets published can never hold it by accident.
 */
export const distFor = (root, emulator) => path.join(root, emulator ? 'dist-emulator' : 'dist');
