// La transaction de l'exemple, à la place du `Tx` que donne le paquet de la base d'un projet.
export type Tx = {
  readonly members: (orgId: string) => Promise<readonly { id: string }[]>;
};
