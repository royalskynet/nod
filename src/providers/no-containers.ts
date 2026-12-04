import type { Computer, Workspace } from '../ports/computer.ts';

const reason =
  'Nod is running with NOD_NO_CONTAINERS=1, so the container browser and workspace are unavailable.';

const fail = () => Promise.reject(new Error(reason));

export function noContainersComputer(): Computer {
  return {
    act: fail,
    download: fail,
    upload: fail,
    screenshot: fail,
    control: fail,
    async *view() {
      throw new Error(reason);
    },
    screenStatus: () => ({ state: 'unavailable' }),
    injectCredentials: fail,
    fillCard: fail,
    cardDestinations: fail,
    checkoutImage: fail,
    currentPage: fail,
    hold: fail,
    close: fail,
    clear: fail,
    discard: fail,
    dispose: async () => {},
  };
}

export function noContainersWorkspace(): Workspace {
  return {
    available: () => false,
    writeArtifact: fail,
    readArtifact: fail,
    open() {
      throw new Error(reason);
    },
    dispose: () => {},
  };
}
