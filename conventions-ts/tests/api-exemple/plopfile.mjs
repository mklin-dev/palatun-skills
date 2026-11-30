// Les générateurs du paquet, comme dans un projet (references/api-socle.md § Le générateur).
import { api } from '@palatun/conventions-ts/plop';

export default (plop) => api(plop, { src: 'src', db: '#db' });
