// Iconos (lucide) y el dibujo de respaldo de cada categoría, para los
// productos que aún no tienen foto (el catálogo de ejemplo no trae).
import {
  Baby,
  Dumbbell,
  Flower2,
  Gift,
  Headphones,
  type LucideIcon,
  PawPrint,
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
  otros: Gift,
};
