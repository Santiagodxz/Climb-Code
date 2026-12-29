// El equipo de práctica: carpetas, archivos, personas, reloj y lo que hay en GitHub.
import { crearSitio, leerDireccion } from './github.js';
import { porNombre } from './objetos.js';

const PERSONAS = {
  alex: ['Alex Rendón', 'alex@example.com'],
  rosa: ['Rosa Pinto', 'rosa@example.com'],
  teo: ['Teo Marín', 'teo@example.com'],
  nubia: ['Nubia Cano', 'nubia@example.com'],
};

const COMIENZO = Date.UTC(2026, 2, 7, 13) / 1000; // sábado 7 de marzo de 2026, 8 de la mañana en Colombia
export const PASO = 300; // cada orden ocurre cinco minutos después de la anterior

export class Mundo {
  constructor() {
    this.archivos = new Map(); // ruta completa → texto
    this.carpetas = new Set(['/', '/home']);
    this.repos = new Map(); // carpeta → Repo
    this.sitios = new Map(); // dueño/nombre → lo que hay en GitHub
    this.sitio = null; // el que se está viendo
    this.ahora = COMIENZO;
    this.usadas = []; // las órdenes de la persona, para revisar los retos
    this.personas = Object.fromEntries(Object.entries(PERSONAS).map(([id, [nombre, correo]]) => [id, {
      id, nombre, correo, cuenta: `${id}-ejemplo`, casa: `/home/${id}`,
      config: new Map([['user.name', nombre], ['user.email', correo], ['init.defaultbranch', 'main']]),
    }]));
    this.ser('alex');
  }

  /** Cambia de persona. Cada una vuelve a la carpeta donde estaba. */
  ser(id) {
    if (!this.personas[id]) throw new Error(`No conozco a «${id}»`);
    if (this.persona) this.persona.carpeta = this.carpeta;
    this.persona = this.personas[id];
    this.crearCarpeta(this.persona.casa);
    this.carpeta = this.persona.carpeta ?? this.persona.casa;
  }

  /** Con qué nombre y a qué hora se guarda algo. */
  firma(repo) {
    const de = (k) => repo?.config.get(k) ?? this.persona.config.get(k);
    return { nombre: de('user.name'), correo: de('user.email'), fecha: this.ahora };
  }

  // ------------------------------------------------------- carpetas y archivos

  /** Una ruta escrita por la persona, completa: `../notas`, `~`, `./a.txt`… */
  completar(ruta) {
    const partes = (ruta.startsWith('/') ? ruta : ruta === '~' || ruta.startsWith('~/') ? this.persona.casa + ruta.slice(1) : `${this.carpeta}/${ruta}`).split('/');
    const quedan = [];
    for (const p of partes) {
      if (p === '..') quedan.pop();
      else if (p && p !== '.') quedan.push(p);
    }
    return `/${quedan.join('/')}`;
  }

  existe(ruta) { return this.archivos.has(ruta) || this.carpetas.has(ruta); }

  crearCarpeta(ruta) {
    for (let r = ruta; r && !this.carpetas.has(r); r = r.slice(0, r.lastIndexOf('/'))) this.carpetas.add(r);
  }

  escribir(ruta, texto) {
    this.crearCarpeta(ruta.slice(0, ruta.lastIndexOf('/')));
    this.archivos.set(ruta, texto);
  }

  /** Borra un archivo y las carpetas que queden vacías, como hace Git. */
  borrarArchivo(ruta) {
    this.archivos.delete(ruta);
    const protegidas = [...this.repos.keys(), this.carpeta, this.persona.casa];
    for (let r = ruta.slice(0, ruta.lastIndexOf('/')); r && !protegidas.includes(r) && !this.listar(r)?.length; r = r.slice(0, r.lastIndexOf('/'))) this.carpetas.delete(r);
  }

  /** Lo que hay justo dentro de una carpeta: [{ nombre, esCarpeta }], o null si no existe. */
  listar(ruta) {
    if (!this.carpetas.has(ruta)) return null;
    const antes = ruta === '/' ? '/' : `${ruta}/`;
    const directo = (r) => r.startsWith(antes) && r !== antes && !r.slice(antes.length).includes('/');
    return [
      ...[...this.carpetas].filter(directo).map((r) => ({ nombre: r.slice(antes.length), esCarpeta: true })),
      ...[...this.archivos.keys()].filter(directo).map((r) => ({ nombre: r.slice(antes.length), esCarpeta: false })),
      ...(this.repos.has(ruta) ? [{ nombre: '.git', esCarpeta: true }] : []),
    ].sort((a, b) => porNombre(a.nombre, b.nombre));
  }

  /** El repositorio de la carpeta donde se está, o el de alguna de más arriba. */
  repoActual() {
    for (let r = this.carpeta; r; r = r.slice(0, r.lastIndexOf('/'))) if (this.repos.has(r)) return this.repos.get(r);
    return null;
  }

  // ----------------------------------------------------------------- GitHub

  buscarSitio(url) {
    const nombre = leerDireccion(url);
    return nombre ? this.sitios.get(nombre) ?? null : null;
  }

  nuevoSitio(completo) {
    this.sitio = crearSitio(this, completo);
    this.sitios.set(completo, this.sitio);
    return this.sitio;
  }
}
