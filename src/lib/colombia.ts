/**
 * Colombia's 32 departments and Bogotá D.C., each with its capital first and
 * then its larger municipalities, for the shipping address form. Buyers in a
 * town not listed pick "Otro municipio" and type it.
 */
export const DEPARTMENTS: { name: string; cities: string[] }[] = [
  { name: "Amazonas", cities: ["Leticia", "Puerto Nariño"] },
  { name: "Antioquia", cities: ["Medellín", "Apartadó", "Bello", "Caldas", "Caucasia", "Copacabana", "Envigado", "Girardota", "Itagüí", "La Ceja", "La Estrella", "Marinilla", "Rionegro", "Sabaneta", "Santa Fe de Antioquia", "Turbo"] },
  { name: "Arauca", cities: ["Arauca", "Arauquita", "Saravena", "Tame"] },
  { name: "Atlántico", cities: ["Barranquilla", "Baranoa", "Galapa", "Malambo", "Puerto Colombia", "Sabanalarga", "Soledad"] },
  { name: "Bogotá D.C.", cities: ["Bogotá"] },
  { name: "Bolívar", cities: ["Cartagena", "Arjona", "El Carmen de Bolívar", "Magangué", "Mompox", "Turbaco"] },
  { name: "Boyacá", cities: ["Tunja", "Chiquinquirá", "Duitama", "Paipa", "Puerto Boyacá", "Sogamoso", "Villa de Leyva"] },
  { name: "Caldas", cities: ["Manizales", "Chinchiná", "La Dorada", "Riosucio", "Villamaría"] },
  { name: "Caquetá", cities: ["Florencia", "San Vicente del Caguán"] },
  { name: "Casanare", cities: ["Yopal", "Aguazul", "Paz de Ariporo", "Villanueva"] },
  { name: "Cauca", cities: ["Popayán", "Puerto Tejada", "Santander de Quilichao"] },
  { name: "Cesar", cities: ["Valledupar", "Aguachica", "Agustín Codazzi", "Bosconia"] },
  { name: "Chocó", cities: ["Quibdó", "Istmina", "Nuquí"] },
  { name: "Córdoba", cities: ["Montería", "Cereté", "Lorica", "Montelíbano", "Sahagún"] },
  { name: "Cundinamarca", cities: ["Chía", "Cajicá", "Facatativá", "Funza", "Fusagasugá", "Girardot", "La Calera", "Madrid", "Mosquera", "Sopó", "Soacha", "Tocancipá", "Zipaquirá"] },
  { name: "Guainía", cities: ["Inírida"] },
  { name: "Guaviare", cities: ["San José del Guaviare"] },
  { name: "Huila", cities: ["Neiva", "Garzón", "La Plata", "Pitalito"] },
  { name: "La Guajira", cities: ["Riohacha", "Fonseca", "Maicao", "San Juan del Cesar", "Uribia"] },
  { name: "Magdalena", cities: ["Santa Marta", "Aracataca", "Ciénaga", "El Banco", "Fundación"] },
  { name: "Meta", cities: ["Villavicencio", "Acacías", "Granada", "Puerto López"] },
  { name: "Nariño", cities: ["Pasto", "Ipiales", "Tumaco", "Túquerres"] },
  { name: "Norte de Santander", cities: ["Cúcuta", "Los Patios", "Ocaña", "Pamplona", "Villa del Rosario"] },
  { name: "Putumayo", cities: ["Mocoa", "Orito", "Puerto Asís"] },
  { name: "Quindío", cities: ["Armenia", "Calarcá", "Circasia", "Montenegro", "Quimbaya", "Salento"] },
  { name: "Risaralda", cities: ["Pereira", "Dosquebradas", "La Virginia", "Santa Rosa de Cabal"] },
  { name: "San Andrés y Providencia", cities: ["San Andrés", "Providencia"] },
  { name: "Santander", cities: ["Bucaramanga", "Barrancabermeja", "Floridablanca", "Girón", "Piedecuesta", "San Gil", "Socorro"] },
  { name: "Sucre", cities: ["Sincelejo", "Corozal", "Sampués", "Tolú"] },
  { name: "Tolima", cities: ["Ibagué", "Espinal", "Honda", "Mariquita", "Melgar"] },
  { name: "Valle del Cauca", cities: ["Cali", "Buenaventura", "Buga", "Cartago", "Jamundí", "Palmira", "Tuluá", "Yumbo"] },
  { name: "Vaupés", cities: ["Mitú"] },
  { name: "Vichada", cities: ["Puerto Carreño"] },
];

/** The department a listed city belongs to, if any. */
export function departmentOf(city: string): string | null {
  return DEPARTMENTS.find((d) => d.cities.includes(city))?.name ?? null;
}
