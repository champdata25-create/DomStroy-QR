/**
 * DOM STROY — Initial Sections, Products & Sample Orders
 */
(function (global) {
  const DEFAULT_SECTIONS = [
    {
      id: "01",
      code: "QR 01",
      name: "01. Kraska va Shpaklyovka",
      shortName: "Kraska va Shpaklyovka",
      subcategories: ["Kraska", "Shpaklyovka"]
    },
    {
      id: "02",
      code: "QR 02",
      name: "02. Emulsiya",
      shortName: "Emulsiya",
      subcategories: []
    }
  ];

  const DEFAULT_PRODUCTS = [
    {
      id: "p-01-marshall-10l",
      sectionId: "01",
      subcategory: "Kraska",
      brand: "Marshall",
      name: "Marshall Interior Bo‘yoq 10 L",
      shortDesc: "Ichki devorlar uchun bo‘yoq",
      description: "Devor va shiftlar uchun suv asosidagi ichki bo‘yoq. Tez quriydi, hidsiz va yuvishga chidamli.",
      price: 285000,
      stockStatus: "in_stock",
      image: "assets/images/paint-bucket-10l.png"
    },
    {
      id: "p-01-shpaklyovka-25kg",
      sectionId: "01",
      subcategory: "Shpaklyovka",
      brand: "Knauf",
      name: "Shpaklyovka 25 kg",
      shortDesc: "Devor tekislash uchun",
      description: "Ichki devor va shiftlarni silliq tekislash uchun yuqori sifatli gipsli shpaklyovka.",
      price: 75000,
      stockStatus: "in_stock",
      image: "assets/images/shpaklyovka-25-kg.svg"
    },
    {
      id: "p-01-chotka-100mm",
      sectionId: "01",
      subcategory: "Kraska",
      brand: "DOM STROY",
      name: "Bo‘yoq cho‘tkasi 100 mm",
      shortDesc: "Burchak va chetlar uchun",
      description: "Burchak, rom va devor chetlarini tekis bo‘yash uchun qulay yog‘och dastali cho‘tka.",
      price: 30000,
      stockStatus: "in_stock",
      image: "assets/images/boyok-chotkasi-100mm.svg"
    },
    {
      id: "p-01-fasad-kraska-10l",
      sectionId: "01",
      subcategory: "Kraska",
      brand: "Tikkurila",
      name: "Fasad kraskasi 10 L",
      shortDesc: "Tashqi devorlar uchun",
      description: "Quyosh nuri, yomg‘ir va sovuqqa chidamli tashqi fasad bo‘yog‘i.",
      price: 310000,
      stockStatus: "low_stock",
      image: "assets/images/paint-bucket-10l.png"
    },
    {
      id: "p-02-suv-emulsiya-5l",
      sectionId: "02",
      subcategory: "",
      brand: "Marshall",
      name: "Suv-emulsiya 5 L",
      shortDesc: "Tez quriydigan oq emulsiya",
      description: "Ichki xonalar uchun nafas oladigan, tez quriydigan oq suv-emulsiya bo‘yog‘i.",
      price: 145000,
      stockStatus: "in_stock",
      image: "assets/images/emulsiya-kanistra-5l.svg"
    },
    {
      id: "p-02-akril-emulsiya-5l",
      sectionId: "02",
      subcategory: "",
      brand: "Tikkurila",
      name: "Akril emulsiya 5 L",
      shortDesc: "Yuviladigan ichki emulsiya",
      description: "Nam latta bilan artishga chidamli, mat yuzali yuqori sifatli akril emulsiya.",
      price: 165000,
      stockStatus: "in_stock",
      image: "assets/images/emulsiya-kanistra-5l.svg"
    },
    {
      id: "p-02-shift-emulsiya-10l",
      sectionId: "02",
      subcategory: "",
      brand: "Marshall",
      name: "Shift emulsiyasi 10 L",
      shortDesc: "Shiftlar uchun mat oq",
      description: "Chiziq qoldirmaydigan, shiftlar uchun maxsus ishlab chiqilgan oppoq emulsiya.",
      price: 220000,
      stockStatus: "in_stock",
      image: "assets/images/paint-bucket-10l.png"
    },
    {
      id: "p-02-fasad-emulsiya-10l",
      sectionId: "02",
      subcategory: "",
      brand: "Caparol",
      name: "Fasad emulsiyasi 10 L",
      shortDesc: "Namlikka chidamli emulsiya",
      description: "Tashqi devorlar va nam xonalar uchun chidamli himoya emulsiyasi.",
      price: 260000,
      stockStatus: "low_stock",
      image: "assets/images/paint-bucket-10l.png"
    }
  ];

  const DEFAULT_ORDERS = [
    {
      id: "ord-1048",
      orderNumber: 1048,
      sectionId: "01",
      customerName: "Aziz",
      customerPhone: "+998 90 123 45 67",
      note: "Bo‘yoqni tekshirib bering",
      pickupMethod: "Kassadan olish",
      status: "accepted",
      createdAt: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
      preparingAt: null,
      readyAt: null,
      completedAt: null,
      total: 580000,
      items: [
        { productId: "p-01-marshall-10l", name: "Marshall Interior Bo‘yoq 10 L", price: 285000, qty: 1, image: "assets/images/paint-bucket-10l.png", checked: false },
        { productId: "p-01-shpaklyovka-25kg", name: "Shpaklyovka 25 kg", price: 75000, qty: 2, image: "assets/images/shpaklyovka-25-kg.svg", checked: false },
        { productId: "p-02-suv-emulsiya-5l", name: "Suv-emulsiya 5 L", price: 145000, qty: 1, image: "assets/images/emulsiya-kanistra-5l.svg", checked: false }
      ]
    },
    {
      id: "ord-1047",
      orderNumber: 1047,
      sectionId: "02",
      customerName: "Dilshod",
      customerPhone: "+998 93 555 12 34",
      note: "",
      pickupMethod: "Kassadan olish",
      status: "preparing",
      createdAt: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
      preparingAt: new Date(Date.now() - 7 * 60 * 1000).toISOString(),
      readyAt: null,
      completedAt: null,
      total: 655000,
      items: [
        { productId: "p-01-marshall-10l", name: "Marshall Interior Bo‘yoq 10 L", price: 285000, qty: 1, image: "assets/images/paint-bucket-10l.png", checked: true },
        { productId: "p-01-shpaklyovka-25kg", name: "Shpaklyovka 25 kg", price: 75000, qty: 2, image: "assets/images/shpaklyovka-25-kg.svg", checked: true },
        { productId: "p-02-shift-emulsiya-10l", name: "Shift emulsiyasi 10 L", price: 220000, qty: 1, image: "assets/images/paint-bucket-10l.png", checked: false }
      ]
    }
  ];

  global.DOM_STROY_SEED = {
    sections: DEFAULT_SECTIONS,
    products: DEFAULT_PRODUCTS,
    orders: DEFAULT_ORDERS,
    nextOrderNumber: 1049
  };
})(window);
