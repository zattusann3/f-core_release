/** Trusted build-time settings. Replace the menu View without replacing SessionActions. */
export const hostConfig = {
  systemMenu: {
    enabled: true,
    showButton: true,
    shortcuts: { contextMenu: true, escape: true },
  },
};
