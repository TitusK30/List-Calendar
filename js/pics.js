// A small picture for an item or a list, found by its words. No match, no picture.
const FOOD = `🥛 milk,creamer,half and half,buttermilk|🥚 egg|🧈 butter,margarine|🧀 cheese,mozzarella,cheddar,parmesan,feta,cream cheese|🥣 yogurt,cereal,oatmeal,oat,granola,soup,broth,hummus,sour cream,salsa verde|🍦 ice cream,popsicle,gelato
🍞 bread,toast,loaf,sourdough|🥐 croissant|🥯 bagel|🫓 tortilla,pita,naan|🥖 baguette|🍔 bun,burger,hamburger|🌭 hot dog|🥞 pancake,syrup,waffle|🍩 donut,doughnut|🧁 cupcake,muffin|🎂 cake|🥧 pie|🍪 cookie,cracker,biscuit
🍎 apple|🍌 banana|🍊 orange,clementine,mandarin,tangerine|🍋 lemon,lime|🍇 grape|🍓 strawberry|🫐 blueberry,berry,raspberry,blackberry|🍒 cherry|🍑 peach,nectarine|🍐 pear|🍍 pineapple|🥭 mango|🍉 watermelon,melon,cantaloupe|🥝 kiwi|🥥 coconut|🥑 avocado,guacamole
🍅 tomato,salsa,ketchup,marinara|🥔 potato|🍠 sweet potato,yam|🥕 carrot|🌽 corn|🥦 broccoli,cauliflower|🥬 lettuce,spinach,kale,cabbage,salad,celery,asparagus,arugula|🫚 ginger|🥒 cucumber,pickle,zucchini|🫑 pepper,bell pepper|🌶️ jalapeno,chili,hot sauce,sriracha|🧅 onion,shallot|🧄 garlic|🍄 mushroom|🍆 eggplant|🫘 bean|🌿 herb,basil,cilantro,parsley,mint,dill
🍗 chicken,turkey|🥩 steak,beef,meat,ground beef,roast|🥓 bacon|🍖 rib,pork,ham,sausage|🐟 fish,salmon,tuna,tilapia,cod|🍤 shrimp|🦀 crab
🍚 rice|🍝 pasta,spaghetti,noodle,macaroni|🍕 pizza|🌮 taco|🌯 burrito|🥪 sandwich,deli|🍟 fry,fries|🍿 popcorn|🥨 pretzel|🥜 peanut,peanut butter,nut,almond,cashew|🍯 honey|🍫 chocolate,protein bar,granola bar,candy bar,snack bar,brownie|🍡 marshmallow|🍬 candy,gum|🧂 salt,spice,seasoning,pepper grinder|💪 protein,protein powder,creatine|🫒 olive,olive oil,oil|🥫 can,sauce,canned,mustard,mayo,mayonnaise,ranch,dressing|🍳 pan|🌾 flour|🧊 ice
☕ coffee,espresso,hot chocolate,cocoa,latte|🍵 tea,matcha|💧 water|🥤 soda,coke,sprite,drink,gatorade,smoothie,energy drink|🧃 juice|🍷 wine|🍺 beer
🧻 toilet paper,paper towel,tissue,napkin,wipe|👂 q tip,qtip,cotton swab|🧼 soap,dish soap,body wash,hand soap|🧴 shampoo,conditioner,lotion,sunscreen,deodorant|🧺 detergent,laundry,dryer sheet|🧽 sponge,cleaner,bleach,windex,lysol|🗑️ trash bag,garbage bag|🪥 toothbrush,toothpaste,floss|🪒 razor|💊 medicine,vitamin,ibuprofen,tylenol,pill,supplement|🩹 bandaid,band aid
👶 diaper,formula,baby|🐶 dog food,dog|🐱 cat food,litter,cat|🔋 battery|💡 light bulb,bulb|🕯️ candle|💐 flower|🎁 gift,present,gift card|🧦 sock|👕 shirt,clothes|👟 shoe|🩱 swimsuit|🔌 charger,cable|🛂 passport|🎟️ ticket|📚 book|🧸 toy|⌚ watch|🕶️ sunglasses|🎧 headphone,airpod|☂️ umbrella|💄 makeup|✏️ pencil,pen|✉️ stamp,envelope|🧥 jacket,coat|👙 bikini|🔑 key`;
const LISTS = `🛒 grocery,shopping,store|🧳 pack,packing,travel,vacation|✈️ trip,flight|🎁 gift,present,christmas|🏠 house,home|🔨 project,repair,fix|🌱 garden,plant,yard|🎬 movie,show,watch|📚 book,read,reading|🎉 party,birthday|🍽️ restaurant,eat,food|📍 place,visit|💼 work|💰 budget,money,bill|👶 baby|🐶 pet,dog|💪 gym,workout|💡 idea|💍 wedding|🎮 game|🎵 song,music|🙏 prayer,church`;
const index = (text) => new Map(text.split(/[|\n]/).flatMap((part) => { const at = part.indexOf(' '); return part.slice(at + 1).split(',').map((w) => [w, part.slice(0, at)]); }));
const food = index(FOOD), lists = index(LISTS);
// The longest words win, and later words beat earlier ones: "chicken soup" is a soup.
function find(map, words) {
  for (let n = Math.min(3, words.length); n; n--) for (let i = words.length - n; i >= 0; i--) { const hit = map.get(words.slice(i, i + n).join(' ')); if (hit) return hit; }
  return '';
}
export const itemPic = (words) => find(food, words);
// Every picture for the chooser, or the ones whose words start with what was typed.
export function pictures(typed = '') {
  const q = typed.trim().toLowerCase(), hits = [...food, ...lists].filter(([w]) => !q || w.split(' ').some((x) => x.startsWith(q)) || w.startsWith(q));
  return [...new Set([...hits.map(([, p]) => p), ...(q ? [] : PICKS)])];
}
// The last emoji in what was typed, if there is one.
export function typedEmoji(text) {
  const parts = globalThis.Intl?.Segmenter ? [...new Intl.Segmenter().segment(text)].map((x) => x.segment) : [...text];
  return parts.filter((x) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(x)).at(-1) || '';
}
export const listPic = (words) => find(lists, words) || '📝';
export const PICKS = ['📝', '🛒', '🧳', '✈️', '🎁', '🏠', '🔨', '🌱', '🎬', '📚', '🎉', '🍽️', '📍', '💼', '💰', '👶', '🐶', '💪', '💡', '❤️', '🎮', '🎵', '🙏', '⭐'];
