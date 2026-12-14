import type { CourseCategory, DishId, DishItem } from './types.ts';

export const DENARO_MENU_DISHES: DishItem[] = [
  {
    id: 'fattoush',
    course: 'cold_meze',
    nameEn: 'Fattoush',
    nameAr: 'فتوش',
    descriptionEn:
      'Crisp garden greens, ruby pomegranate jewels, radish, sumac-roasted pita & molasses vinaigrette.',
    descriptionAr:
      'خضار طازجة مقرمشة مع حبوب الرمان، فجل، خبز محمص بالسماق وصلصة دبس الرمان.',
  },
  {
    id: 'tabbouleh',
    course: 'cold_meze',
    nameEn: 'Tabbouleh',
    nameAr: 'تبولة',
    descriptionEn:
      'Hand-chopped flat-leaf parsley, ripe vine tomatoes, mint, fine bulgur, lemon & cold-pressed olive oil.',
    descriptionAr:
      'بقدونس مفروم يدوياً، طماطم ناضجة، نعناع طازج، برغل ناعم، ليمون وزيت زيتون بكر.',
  },
  {
    id: 'potatoes_coriander',
    course: 'hot_meze',
    nameEn: 'Potatoes with Coriander',
    nameAr: 'بطاطا بالكزبرة',
    descriptionEn:
      'Golden crisp cubed potatoes tossed with fresh green coriander, roasted garlic & subtle Aleppo pepper.',
    descriptionAr:
      'مكعبات بطاطا ذهبية مقرمشة مقلبة بالكزبرة الخضراء الطازجة، الثوم المحمص والفلفل الحلبي.',
  },
  {
    id: 'chicken_liver',
    course: 'hot_meze',
    nameEn: 'Chicken Liver',
    nameAr: 'كبد دجاج',
    descriptionEn:
      'Pan-seared tender chicken liver glazed in reduced pomegranate molasses with toasted pine nuts.',
    descriptionAr:
      'كبد دجاج محمر مطهو بدبس الرمان المركز ومزين بالصنوبر المحمص والأعشاب الطازجة.',
  },
  {
    id: 'lamb_sausages',
    course: 'hot_meze',
    nameEn: 'Lamb Sausages',
    nameAr: 'نقانق اللحم',
    descriptionEn:
      'Spiced artisanal lamb makanek seared with citrus glaze, roasted garlic & aromatic Levantine spices.',
    descriptionAr:
      'نقانق لحم غنم متبلة بالتوابل الشامية الأصيلة ومحمصة مع عصير الليمون والثوم.',
  },
  {
    id: 'cheese_rolls',
    course: 'hot_meze',
    nameEn: 'Cheese Rolls',
    nameAr: 'برك جبنة',
    descriptionEn:
      'Delicate golden-fried pastry cigars filled with whipped akkawi & mozzarella cheese and wild parsley.',
    descriptionAr:
      'رقائق مقرمشة ذهبية محشوة بمزيج جبنة العكاوي والموزاريلا والبقدونس الطازج.',
  },
  {
    id: 'che_kofta',
    course: 'cold_meze',
    nameEn: 'Che Kofta',
    nameAr: 'شي كوفتا',
    descriptionEn:
      'Traditional spiced bulgur & Anatolian chili-herb kofta hand-pressed with pomegranate drizzle & lettuce.',
    descriptionAr:
      'تشي كوفتا تقليدية متبلة بالبهارات والأعشاب ودبس الفليفلة مع دبس الرمان والخس الطازج.',
  },
  {
    id: 'main_pistachio_rice',
    course: 'main_course',
    nameEn: 'Main Dish (Rice with Chicken & Pistachio Sauce)',
    nameAr: 'الطبق الرئيسي (رز مع دجاج وصلصة الفستق)',
    descriptionEn:
      'Herb-roasted chicken over fragrant saffron rice crowned with velvety emerald pistachio cream sauce.',
    descriptionAr:
      'دجاج مشوي بالأعشاب يقدم فوق رز بالزعفران مع صلصة كريمة الفستق الحلبي الفاخرة.',
  },
];

export const DISH_MAP: Record<DishId, DishItem> = DENARO_MENU_DISHES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DishId, DishItem>,
);

export const COURSE_LABELS: Record<CourseCategory, { en: string; ar: string }> = {
  cold_meze: { en: 'Cold Meze & Salads', ar: 'المقبلات الباردة والسلطات' },
  hot_meze: { en: 'Hot Meze', ar: 'المقبلات الساخنة' },
  main_course: { en: 'Signature Main Course', ar: 'الطبق الرئيسي المميز' },
};
