// Browser storage can be switched off on a locked-down computer, and then even looking at the storage object throws.
// These take a function that returns the storage, so that the look happens inside the guard, and carry on without it.
export const readStored = (getStorage, key) => { try { return getStorage().getItem(key) ?? ''; } catch { return ''; } };
export const writeStored = (getStorage, key, value) => { try { getStorage().setItem(key, value); } catch { /* storage is off: carry on without it */ } };
export const removeStored = (getStorage, key) => { try { getStorage().removeItem(key); } catch { /* storage is off: carry on without it */ } };
