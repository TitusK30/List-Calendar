// Works out which part of the store an item lives in.
export const AISLES = [
  ['produce', 'Produce'], ['bakery', 'Bakery'], ['meat', 'Meat and fish'], ['dairy', 'Dairy and eggs'],
  ['pantry', 'Pantry'], ['snacks', 'Snacks'], ['drinks', 'Drinks'], ['frozen', 'Frozen'],
  ['home', 'Household'], ['care', 'Personal care'], ['other', 'Everything else'],
];

const WORDS = {
  produce: 'apple,apricot,artichoke,arugula,asparagus,avocado,banana,basil,beet,bell pepper,berry,blackberry,blueberry,bok choy,broccoli,brussels sprout,cabbage,cantaloupe,carrot,cauliflower,celery,cherry,chive,cilantro,clementine,collard,corn on the cob,cucumber,dill,eggplant,fennel,fruit,garlic,ginger,grape,grapefruit,green bean,green onion,herb,jalapeno,kale,kiwi,leek,lemon,lettuce,lime,mandarin,mango,melon,mint,mushroom,nectarine,onion,orange,papaya,parsley,parsnip,peach,pear,pepper,pineapple,plum,pomegranate,potato,pumpkin,radish,raspberry,romaine,rosemary,salad,scallion,serrano,shallot,snap pea,spinach,spring mix,sprout,squash,strawberry,sweet potato,thyme,tomato,turnip,vegetable,veggie,watermelon,yam,zucchini,tofu',
  bakery: 'bagel,baguette,bread,brioche,bun,cake,ciabatta,cinnamon roll,croissant,cupcake,donut,english muffin,flatbread,hamburger bun,hot dog bun,muffin,naan,pastry,pie,pita,roll,sourdough,tortilla,wrap',
  meat: 'bacon,beef,bratwurst,brisket,chicken,chicken breast,chicken thigh,chorizo,cod,crab,deli meat,fish,ground beef,ground turkey,ham,hot dog,lamb,lunch meat,meat,meatball,pepperoni,pork,prosciutto,rib,roast,salami,salmon,sausage,shrimp,steak,tilapia,turkey,wing',
  dairy: 'almond milk,butter,cheddar,cheese,coffee creamer,cottage cheese,cream,cream cheese,creamer,egg,feta,greek yogurt,half and half,heavy cream,margarine,milk,mozzarella,oat milk,parmesan,ricotta,sour cream,soy milk,string cheese,whipped cream,whipping cream,yogurt,biscuit dough,hummus',
  pantry: 'alfredo,almond butter,applesauce,avocado oil,baking powder,baking soda,barbecue sauce,bay leaf,bbq sauce,bean,black bean,black pepper,bouillon,bread crumb,broth,brown sugar,canned corn,canned tomato,cereal,chia seed,chicken broth,chicken stock,chickpea,chili powder,chocolate chip,cinnamon,coconut milk,coconut oil,cooking spray,corn starch,cornmeal,cornstarch,couscous,cumin,curry,diced tomato,enchilada sauce,flour,garlic powder,granola,gravy,honey,hot sauce,italian seasoning,jam,jelly,ketchup,kidney bean,lasagna,lentil,macaroni,maple syrup,mac and cheese,marinara,mayo,mayonnaise,mustard,noodle,nutella,oat,oatmeal,oil,olive,olive oil,onion powder,oregano,pancake mix,paprika,pasta,pasta sauce,peanut butter,pickle,pinto bean,powdered sugar,quinoa,ramen,ranch,refried bean,relish,rice,salad dressing,dressing,salsa,salt,sauce,seasoning,sesame oil,soup,soy sauce,spaghetti,spice,sriracha,stock,stuffing,sugar,syrup,taco seasoning,taco shell,tomato paste,tomato sauce,tomato soup,tuna,vanilla,vanilla extract,vegetable oil,vinegar,yeast',
  snacks: 'almond,candy,cashew,chip,chocolate,cookie,cooky,cracker,dried fruit,fruit snack,goldfish,granola bar,gum,gummy,jerky,marshmallow,nut,peanut,pecan,pistachio,popcorn,potato chip,pretzel,protein bar,raisin,snack,tortilla chip,trail mix,walnut',
  drinks: 'apple juice,beer,coffee,coke,cider,drink,electrolyte,energy drink,espresso,gatorade,ginger ale,green tea,hot chocolate,juice,kombucha,lemonade,orange juice,pop,root beer,seltzer,soda,sparkling water,sprite,tea,water,wine',
  frozen: 'frozen,french fry,fries,gelato,ice,ice cream,popsicle,sherbet,sorbet,tater tot,waffle,frozen pizza,pizza roll,pizza',
  home: 'air freshener,aluminum foil,baggie,battery,bleach,broom,candle,cat food,cat litter,charcoal,cleaner,coffee filter,cup,detergent,dish soap,dishwasher pod,dog food,dog treat,dryer sheet,fabric softener,foil,garbage bag,kleenex,laundry,laundry detergent,light bulb,litter,napkin,paper plate,paper towel,parchment paper,pet food,plastic wrap,plate,sponge,straw,tide pod,tin foil,tissue,toilet paper,trash bag,windex,wipe,ziploc,ziploc bag',
  care: 'advil,allergy medicine,baby wipe,bandage,band aid,body wash,chapstick,conditioner,contact solution,cotton ball,cotton swab,cough drop,deodorant,diaper,face wash,floss,hair spray,hair tie,hand sanitizer,hand soap,ibuprofen,lotion,makeup,medicine,mouthwash,nail polish,pad,q tip,razor,shampoo,shaving cream,soap,sunscreen,tampon,toothbrush,toothpaste,tylenol,vitamin',
};

// Singular, lower case, letters only: "2 lbs Tomatoes" becomes "lb tomato".
const one = (w) => (w.length < 4 || /(ss|us)$/.test(w) ? w
  : /ies$/.test(w) && w.length > 4 ? w.slice(0, -3) + 'y'
  : /(oes|shes|ches|sses|xes)$/.test(w) ? w.slice(0, -2)
  : w.replace(/s$/, ''));
export const words = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '').split(/[^a-z]+/).filter(Boolean).map(one);

const MAP = new Map();
for (const [aisle, list] of Object.entries(WORDS)) for (const w of list.split(',')) MAP.set(words(w).join(' '), aisle);

// The longest known phrase wins, so "peanut butter" beats "butter". On a tie the
// later word wins, because English puts the thing itself last: "turkey sausage".
export function guess(text) {
  const w = words(text);
  if (w.includes('frozen')) return 'frozen';
  for (let n = Math.min(4, w.length); n; n--) {
    for (let i = w.length - n; i >= 0; i--) {
      const hit = MAP.get(w.slice(i, i + n).join(' '));
      if (hit) return hit;
    }
  }
  return 'other';
}
