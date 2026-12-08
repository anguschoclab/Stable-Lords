/** Shared flat stubs for EntityLink's dependencies (button + dossier panels). */
export const button = {
  /**
   * Renders the mocked UI button as a plain HTML button.
   */
  Button: ({ children, ...props }: any) => <button {...props}>{children}</button>,
};

export const warriorDossier = {
  /**
   * Renders a stable marker for the warrior dossier panel in tests.
   */
  WarriorDossier: () => <div>Warrior Dossier</div>,
};

export const stableDossier = {
  /**
   * Renders a stable marker for the stable dossier panel in tests.
   */
  StableDossier: () => <div>Stable Dossier</div>,
};
