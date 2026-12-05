import { IProductSpecifications } from '../../models/Product.model';

export interface SeedProductInput {
  sku: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  currency: 'INR';
  specifications: IProductSpecifications;
}

export const SEED_PRODUCTS: SeedProductInput[] = [
  {
    sku: 'PHN-ONEPLUS-NCE4',
    name: 'OnePlus Nord CE 4 5G',
    brand: 'OnePlus',
    category: 'smartphone',
    price: 24999,
    currency: 'INR',
    specifications: {
      batteryMah: 5500,
      cameraMp: 50,
      display: '6.7" AMOLED 120Hz',
      storageGb: 128,
      ramGb: 8,
      processor: 'Snapdragon 7 Gen 3',
    },
  },
  {
    sku: 'PHN-IQOO-Z9PRO',
    name: 'iQOO Z9s Pro 5G',
    brand: 'iQOO',
    category: 'smartphone',
    price: 26999,
    currency: 'INR',
    specifications: {
      batteryMah: 5500,
      cameraMp: 50,
      display: '6.77" Curved AMOLED 120Hz',
      storageGb: 256,
      ramGb: 8,
      processor: 'Snapdragon 7 Gen 3',
    },
  },
  {
    sku: 'PHN-NOTHING-2A',
    name: 'Nothing Phone (2a) 5G',
    brand: 'Nothing',
    category: 'smartphone',
    price: 23999,
    currency: 'INR',
    specifications: {
      batteryMah: 5000,
      cameraMp: 50,
      display: '6.7" Flexible AMOLED 120Hz',
      storageGb: 128,
      ramGb: 8,
      processor: 'Dimensity 7200 Pro',
    },
  },
  {
    sku: 'PHN-SAMSUNG-M55',
    name: 'Samsung Galaxy M55 5G',
    brand: 'Samsung',
    category: 'smartphone',
    price: 27999,
    currency: 'INR',
    specifications: {
      batteryMah: 5000,
      cameraMp: 50,
      display: '6.7" Super AMOLED+ 120Hz',
      storageGb: 128,
      ramGb: 8,
      processor: 'Snapdragon 7 Gen 1',
    },
  },
  {
    sku: 'PHN-REDMI-N13P',
    name: 'Redmi Note 13 Pro 5G',
    brand: 'Xiaomi',
    category: 'smartphone',
    price: 25999,
    currency: 'INR',
    specifications: {
      batteryMah: 5100,
      cameraMp: 200,
      display: '6.67" 1.5K AMOLED 120Hz',
      storageGb: 128,
      ramGb: 8,
      processor: 'Snapdragon 7s Gen 2',
    },
  },
  {
    sku: 'PHN-REALME-P1',
    name: 'Realme P1 5G',
    brand: 'Realme',
    category: 'smartphone',
    price: 15999,
    currency: 'INR',
    specifications: {
      batteryMah: 5000,
      cameraMp: 50,
      display: '6.67" AMOLED 120Hz',
      storageGb: 128,
      ramGb: 6,
      processor: 'Dimensity 7050',
    },
  },
  {
    sku: 'PHN-PIXEL-8A',
    name: 'Google Pixel 8a',
    brand: 'Google',
    category: 'smartphone',
    price: 49999,
    currency: 'INR',
    specifications: {
      batteryMah: 4492,
      cameraMp: 64,
      display: '6.1" OLED 120Hz',
      storageGb: 128,
      ramGb: 8,
      processor: 'Google Tensor G3',
    },
  },
  {
    sku: 'PHN-ONEPLUS-12R',
    name: 'OnePlus 12R 5G',
    brand: 'OnePlus',
    category: 'smartphone',
    price: 39999,
    currency: 'INR',
    specifications: {
      batteryMah: 5500,
      cameraMp: 50,
      display: '6.78" LTPO AMOLED 120Hz',
      storageGb: 256,
      ramGb: 8,
      processor: 'Snapdragon 8 Gen 2',
    },
  },
  {
    sku: 'PHN-SAMSUNG-S24',
    name: 'Samsung Galaxy S24 5G',
    brand: 'Samsung',
    category: 'smartphone',
    price: 69999,
    currency: 'INR',
    specifications: {
      batteryMah: 4000,
      cameraMp: 50,
      display: '6.2" Dynamic AMOLED 2X 120Hz',
      storageGb: 256,
      ramGb: 8,
      processor: 'Exynos 2400',
    },
  },
  {
    sku: 'PHN-IPHONE-15',
    name: 'Apple iPhone 15',
    brand: 'Apple',
    category: 'smartphone',
    price: 74900,
    currency: 'INR',
    specifications: {
      batteryMah: 3349,
      cameraMp: 48,
      display: '6.1" Super Retina XDR OLED',
      storageGb: 128,
      ramGb: 6,
      processor: 'Apple A16 Bionic',
    },
  },
];
