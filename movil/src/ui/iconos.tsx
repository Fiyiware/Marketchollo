// Iconos (lucide) y el dibujo de respaldo de cada categoría, para los
// productos que aún no tienen foto (el catálogo de ejemplo no trae).
import {
  Baby,
  Car,
  Dumbbell,
  Flower2,
  Gift,
  Hammer,
  Headphones,
  HeartPulse,
  type LucideIcon,
  PawPrint,
  Pencil,
  Shirt,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react-native';

export const ICONO_CATEGORIA: Record<string, LucideIcon> = {
  electronica: Headphones,
  hogar: UtensilsCrossed,
  moda: Shirt,
  belleza: Sparkles,
  deporte: Dumbbell,
  juguetes: Baby,
  mascotas: PawPrint,
  jardin: Flower2,
  salud: HeartPulse,
  bricolaje: Hammer,
  coche: Car,
  papeleria: Pencil,
  otros: Gift,
};
