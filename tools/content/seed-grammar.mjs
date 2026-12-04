// Grammar points 小学中年级 → 高中 (GDD §4.1, §4.12). The first three (am/is/are, plural -s, can) stay in
// knowledge.xlsx; these go to assets/content-src/knowledge/grammar.xlsx, which the content build merges in.
// Each point: a short Chinese rule, 4 right sentences, 4 wrong ones, 4 fill-in choices, 3 build-a-sentence rows.
// `needs` = words the point is about; the gate is one word of the point's own band (see gateOf): the point enters the
// learning queue once that word is being learnt (stage ≥ 2), so a band's grammar is spread through the band.
// Re-run: node tools/content/seed-grammar.mjs   (overwrites grammar.xlsx), then npm run content.
import ExcelJS from 'exceljs';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** one grammar point. choices: [question with ___, options, answer]; make: [Chinese, the sentence's tiles, decoy tiles] */
const g = (id, band, title, explain, examples, wrongs, choices, make, needs) => ({ id, band, title, explain, examples, wrongs, choices, make, needs });

export const GRAMMAR = [
  /* ---------------- 小学中年级 p2 ---------------- */
  g('g:have_has', 'p2', 'have / has', '「有」：I、you、we、they 和复数用 have；he、she、it 和单个的人或东西用 has。',
    ['I have a red bag.', 'She has two cats.', 'They have a big house.', 'The dog has a ball.'],
    ['She have two cats.', 'I has a red bag.', 'The dog have a ball.', 'He have a pen.'],
    [['He ___ a new kite.', ['have', 'has'], 'has'], ['We ___ three apples.', ['have', 'has'], 'have'], ['My mother ___ a blue hat.', ['have', 'has'], 'has'], ['You ___ a nice bike.', ['have', 'has'], 'have']],
    [['她有一只小狗。', 'She has a little dog.', ['have']], ['我们有很多书。', 'We have many books.', ['has']], ['这只鸟有两只翅膀。', 'The bird has two wings.', ['have']]],
    ['have', 'bag', 'kite']),
  g('g:this_that', 'p2', 'this / that / these / those', '近处一个用 this，远处一个用 that；近处几个用 these，远处几个用 those。',
    ['This is my pen.', 'That is a tall tree.', 'These are my shoes.', 'Those are big birds.'],
    ['These is my pen.', 'This are my shoes.', 'Those is a tall tree.', 'That are big birds.'],
    [['___ are my friends. (近处几个)', ['This', 'These', 'That'], 'These'], ['___ is the moon. (远处一个)', ['That', 'Those', 'These'], 'That'], ['___ is my cup. (近处一个)', ['This', 'These', 'Those'], 'This'], ['___ are stars. (远处几个)', ['Those', 'That', 'This'], 'Those']],
    [['这是我的书包。', 'This is my schoolbag.', ['These', 'are']], ['那些是羊。', 'Those are sheep.', ['That', 'is']], ['这些是我的铅笔。', 'These are my pencils.', ['This', 'is']]],
    ['pencil', 'this', 'that']),
  g('g:there_be', 'p2', 'There is / There are', '「某处有……」：一个东西用 There is，几个用 There are。',
    ['There is a cat under the bed.', 'There are five eggs in the box.', 'There is a book on the desk.', 'There are many fish in the river.'],
    ['There are a cat under the bed.', 'There is five eggs in the box.', 'There are a book on the desk.', 'There is many fish in the river.'],
    [['There ___ a bird in the tree.', ['is', 'are'], 'is'], ['There ___ two pigs on the farm.', ['is', 'are'], 'are'], ['There ___ some flowers in the garden.', ['is', 'are'], 'are'], ['There ___ an apple on the plate.', ['is', 'are'], 'is']],
    [['桌子上有一个杯子。', 'There is a cup on the table.', ['are']], ['房间里有三把椅子。', 'There are three chairs in the room.', ['is']], ['墙上有一幅画。', 'There is a picture on the wall.', ['are']]],
    ['room', 'there', 'box']),
  g('g:in_on_under', 'p2', '方位介词 in / on / under / behind', '在……里面 in，在……上面 on，在……下面 under，在……后面 behind。',
    ['The cat is in the box.', 'The book is on the desk.', 'The ball is under the chair.', 'The dog is behind the door.'],
    ['The cat is in of the box.', 'The book is at on the desk.', 'The ball is under of the chair.', 'The dog is behind of the door.'],
    [['鱼在水里：The fish is ___ the water.', ['in', 'on', 'under'], 'in'], ['帽子在头上：The hat is ___ his head.', ['on', 'in', 'under'], 'on'], ['猫在床下：The cat is ___ the bed.', ['under', 'on', 'in'], 'under'], ['兔子在树后面：The rabbit is ___ the tree.', ['behind', 'in', 'on'], 'behind']],
    [['苹果在篮子里。', 'The apple is in the basket.', ['on']], ['鞋子在床下面。', 'The shoes are under the bed.', ['on']], ['小鸟在屋顶上。', 'The bird is on the roof.', ['under']]],
    ['chair', 'behind', 'desk']),
  g('g:pronoun_case', 'p2', 'I / me / my', '做动作的人用 I、he、she、we、they；被做动作的用 me、him、her、us、them；「……的」用 my、his、her、our、their。',
    ['I like him.', 'She helps me.', 'This is my cat.', 'We play with them.'],
    ['Me like him.', 'She helps I.', 'This is me cat.', 'Us play with they.'],
    [['Please help ___.', ['me', 'I', 'my'], 'me'], ['___ name is Tom.', ['His', 'He', 'Him'], 'His'], ['___ are good friends.', ['We', 'Us', 'Our'], 'We'], ['I can see ___.', ['them', 'they', 'their'], 'them']],
    [['她爱她的妈妈。', 'She loves her mother.', ['he', 'him']], ['他们和我们玩。', 'They play with us.', ['we', 'our']], ['这是我的风筝。', 'This is my kite.', ['me', 'I']]],
    ['brother', 'his', 'her']),
  g('g:wh_question', 'p2', '特殊疑问词 what / where / who / how', '问什么用 what，问哪里用 where，问谁用 who，问怎样、多少用 how。疑问词放在句子最前面。',
    ['What is this?', 'Where is my bag?', 'Who is that girl?', 'How old are you?'],
    ['This is what?', 'Where my bag is?', 'Who that girl is?', 'Old how are you?'],
    [['— ___ is your bag? — It is under the desk.', ['Where', 'What', 'Who'], 'Where'], ['— ___ is he? — He is my brother.', ['Who', 'Where', 'How'], 'Who'], ['— ___ is it? — It is a kite.', ['What', 'Who', 'Where'], 'What'], ['— ___ are you? — I am fine.', ['How', 'What', 'Who'], 'How']],
    [['你的猫在哪里？', 'Where is your cat?', ['What']], ['那个男孩是谁？', 'Who is that boy?', ['How']], ['这是什么？', 'What is this?', ['Who']]],
    ['mother', 'where', 'who']),

  /* ---------------- 小学高年级 p3 ---------------- */
  g('g:present_simple', 'p3', '一般现在时：he / she 后面动词加 s', '经常做的事用一般现在时。he、she、it 和单个的人做主语时，动词加 s 或 es（go → goes，watch → watches）。',
    ['I get up at seven every day.', 'She goes to school by bus.', 'He watches TV after dinner.', 'My father reads books at night.'],
    ['She go to school by bus.', 'He watch TV after dinner.', 'I gets up at seven every day.', 'My father read books at night.'],
    [['Tom ___ football every Sunday.', ['plays', 'play', 'playing'], 'plays'], ['They ___ English every day.', ['study', 'studies', 'studying'], 'study'], ['My sister ___ her teeth every morning.', ['brushes', 'brush', 'brushing'], 'brushes'], ['___ she like milk?', ['Does', 'Do', 'Is'], 'Does']],
    [['他每天走路上学。', 'He walks to school every day.', ['walk']], ['我妈妈每天做早饭。', 'My mother cooks breakfast every day.', ['cook']], ['她喜欢唱歌吗？', 'Does she like singing?', ['Do', 'likes']]],
    ['every', 'usually', 'often', 'always']),
  g('g:present_continuous', 'p3', '现在进行时 be + doing', '正在做的事：am / is / are + 动词 -ing（run → running，make → making）。常和 now、Look! 一起用。',
    ['I am reading a book now.', 'Look! The boys are running.', 'She is making a cake.', 'What are you doing?'],
    ['I reading a book now.', 'Look! The boys is running.', 'She is make a cake.', 'What you are doing?'],
    [['Listen! She ___ singing.', ['is', 'are', 'am'], 'is'], ['They are ___ in the river.', ['swimming', 'swim', 'swims'], 'swimming'], ['Look! The baby ___.', ['is sleeping', 'sleeps', 'sleeping'], 'is sleeping'], ['I am ___ a letter now.', ['writing', 'write', 'writes'], 'writing']],
    [['他正在画画。', 'He is drawing a picture.', ['draws', 'are']], ['我们正在吃午饭。', 'We are having lunch.', ['is', 'have']], ['你在做什么？', 'What are you doing?', ['do', 'is']]],
    ['now', 'look', 'listen']),
  g('g:past_regular', 'p3', '一般过去时：规则动词加 ed', '过去发生的事，动词加 ed（play → played，live → lived，stop → stopped）。常和 yesterday、last week、ago 一起用。',
    ['I played football yesterday.', 'She visited her grandma last week.', 'We watched a film last night.', 'He stopped the car.'],
    ['I play football yesterday.', 'She visit her grandma last week.', 'We watching a film last night.', 'He stoped the car.'],
    [['They ___ the room yesterday.', ['cleaned', 'clean', 'cleans'], 'cleaned'], ['I ___ my homework last night.', ['finished', 'finish', 'finishes'], 'finished'], ['She ___ in Beijing two years ago.', ['lived', 'lives', 'live'], 'lived'], ['The bus ___ at the gate.', ['stopped', 'stoped', 'stops'], 'stopped']],
    [['我昨天帮了妈妈。', 'I helped my mother yesterday.', ['help']], ['他上周日打了篮球。', 'He played basketball last Sunday.', ['plays']], ['我们昨晚看了电视。', 'We watched TV last night.', ['watch']]],
    ['yesterday', 'ago', 'last']),
  g('g:past_irregular', 'p3', '一般过去时：不规则动词', '有些动词的过去式要单独记：go → went，see → saw，eat → ate，have → had，buy → bought，come → came。',
    ['I went to the park yesterday.', 'We saw a big elephant.', 'She ate an apple this morning.', 'He bought a new bike last week.'],
    ['I goed to the park yesterday.', 'We seed a big elephant.', 'She eated an apple this morning.', 'He buyed a new bike last week.'],
    [['Jack ___ up the beanstalk yesterday.', ['went', 'goed', 'goes'], 'went'], ['I ___ a rainbow after the rain.', ['saw', 'seed', 'see'], 'saw'], ['We ___ a good time last night.', ['had', 'haved', 'has'], 'had'], ['My uncle ___ to see us last Sunday.', ['came', 'comed', 'comes'], 'came']],
    [['我昨天去了动物园。', 'I went to the zoo yesterday.', ['go', 'goed']], ['她买了一本新书。', 'She bought a new book.', ['buyed', 'buys']], ['我们吃了很多水果。', 'We ate lots of fruit.', ['eated', 'eat']]],
    ['went', 'saw', 'bought', 'yesterday']),
  g('g:going_to', 'p3', '一般将来时 be going to', '打算要做的事：am / is / are going to + 动词原形。常和 tomorrow、next week 一起用。',
    ['I am going to visit my grandpa tomorrow.', 'We are going to have a picnic.', 'She is going to read a book tonight.', 'What are you going to do?'],
    ['I going to visit my grandpa tomorrow.', 'We are going to having a picnic.', 'She is going read a book tonight.', 'What you are going to do?'],
    [['They ___ going to fly a kite.', ['are', 'is', 'am'], 'are'], ['I am going to ___ a cake.', ['make', 'making', 'makes'], 'make'], ['He is going to swim ___.', ['tomorrow', 'yesterday', 'last week'], 'tomorrow'], ['___ you going to the zoo?', ['Are', 'Do', 'Is'], 'Are']],
    [['我明天要去爬山。', 'I am going to climb the hill tomorrow.', ['climbing', 'is']], ['她打算买一条裙子。', 'She is going to buy a dress.', ['buys', 'are']], ['你们打算做什么？', 'What are you going to do?', ['doing', 'is']]],
    ['tomorrow', 'next', 'tonight']),
  g('g:will', 'p3', '一般将来时 will', '将来会发生的事、临时决定：will + 动词原形，所有人称都一样。否定是 will not（won\'t）。',
    ['It will rain tomorrow.', 'I will help you.', 'She will be ten next year.', 'We won\'t be late.'],
    ['It will rains tomorrow.', 'I will helping you.', 'She wills be ten next year.', 'We will not to be late.'],
    [['I think it ___ be sunny tomorrow.', ['will', 'is', 'was'], 'will'], ['He will ___ you a letter.', ['send', 'sends', 'sent'], 'send'], ['Don\'t worry. I ___ tell anyone.', ['won\'t', 'don\'t', 'didn\'t'], 'won\'t'], ['___ you come to my party?', ['Will', 'Do', 'Are'], 'Will']],
    [['明天会下雨。', 'It will rain tomorrow.', ['rains', 'is']], ['我会给你打电话。', 'I will call you.', ['calls', 'am']], ['他明年就十二岁了。', 'He will be twelve next year.', ['is', 'was']]],
    ['will', 'tomorrow', 'future']),
  g('g:comparative', 'p3', '比较级 -er / more … than', '两个比较：短词加 er（tall → taller，big → bigger，happy → happier），长词前面加 more（more beautiful），后面用 than。',
    ['An elephant is bigger than a dog.', 'My sister is taller than me.', 'This book is more interesting than that one.', 'Summer is hotter than spring.'],
    ['An elephant is big than a dog.', 'My sister is more taller than me.', 'This book is interestinger than that one.', 'Summer is hoter than spring.'],
    [['A plane is ___ than a car.', ['faster', 'fast', 'fastest'], 'faster'], ['Today is ___ than yesterday.', ['colder', 'cold', 'more cold'], 'colder'], ['This dress is ___ than that one.', ['more beautiful', 'beautifuler', 'beautiful'], 'more beautiful'], ['Tom is heavier ___ Jim.', ['than', 'then', 'as'], 'than']],
    [['我的猫比你的猫小。', 'My cat is smaller than your cat.', ['small', 'smallest']], ['数学比英语难。', 'Maths is harder than English.', ['hard', 'more']], ['这个故事比那个更有趣。', 'This story is more interesting than that one.', ['interestinger']]],
    ['short', 'tall', 'heavy']),
  g('g:superlative', 'p3', '最高级 the -est / the most', '三个或更多里「最……」：the + 词尾加 est（the tallest，the biggest），长词用 the most（the most beautiful）。good → better → best。',
    ['He is the tallest boy in our class.', 'The whale is the biggest animal.', 'This is the most beautiful flower.', 'She is the best singer in the school.'],
    ['He is the taller boy in our class.', 'The whale is the most big animal.', 'This is the beautifulest flower.', 'She is the goodest singer in the school.'],
    [['The giraffe is ___ animal in the zoo.', ['the tallest', 'taller', 'the taller'], 'the tallest'], ['This is the ___ day of the year.', ['hottest', 'hotest', 'hotter'], 'hottest'], ['Who is ___ student in your class?', ['the best', 'the goodest', 'better'], 'the best'], ['It is the ___ important thing.', ['most', 'more', 'much'], 'most']],
    [['他是我们班跑得最快的。', 'He is the fastest in our class.', ['faster', 'fast']], ['冬天是最冷的季节。', 'Winter is the coldest season.', ['colder', 'cold']], ['这是最好的礼物。', 'This is the best present.', ['goodest', 'better']]],
    ['beautiful', 'best', 'most']),
  g('g:some_any', 'p3', 'some / any', '「一些」：肯定句用 some；否定句和问句用 any。请别人吃东西的问句也用 some（Would you like some tea?）。',
    ['I have some sweets.', 'There aren\'t any eggs in the fridge.', 'Do you have any brothers?', 'Would you like some juice?'],
    ['I have any sweets.', 'There aren\'t some eggs in the fridge.', 'I don\'t have some money.', 'There is any milk in the cup.'],
    [['There is ___ water in the bottle.', ['some', 'any'], 'some'], ['Are there ___ birds in the tree?', ['any', 'some'], 'any'], ['I don\'t have ___ pencils.', ['any', 'some'], 'any'], ['Would you like ___ bread?', ['some', 'any'], 'some']],
    [['我有一些新书。', 'I have some new books.', ['any']], ['冰箱里没有牛奶。', 'There isn\'t any milk in the fridge.', ['some']], ['你有铅笔吗？', 'Do you have any pencils?', ['some']]],
    ['money', 'some', 'any']),
  g('g:much_many', 'p3', 'many / much / a lot of', '能数的复数名词用 many（many books）；不能数的用 much（much water）；a lot of 两种都能用。问多少：How many / How much。',
    ['There are many people in the park.', 'I don\'t have much time.', 'She has a lot of friends.', 'How much water do you need?'],
    ['There are much people in the park.', 'I don\'t have many time.', 'How many water do you need?', 'He has much books.'],
    [['How ___ apples do you want?', ['many', 'much'], 'many'], ['There isn\'t ___ milk left.', ['much', 'many'], 'much'], ['We have ___ homework today.', ['a lot of', 'many', 'a lot'], 'a lot of'], ['How ___ is the T-shirt?', ['much', 'many'], 'much']],
    [['公园里有很多花。', 'There are many flowers in the park.', ['much']], ['杯子里没多少水了。', 'There isn\'t much water in the cup.', ['many']], ['这本书多少钱？', 'How much is the book?', ['many']]],
    ['many', 'much', 'lot']),
  g('g:must_should', 'p3', 'must / should / mustn\'t', 'must「必须」，mustn\'t「绝对不可以」，should「应该」。后面都用动词原形。',
    ['You must stop at the red light.', 'We should help each other.', 'You mustn\'t play with fire.', 'He should go to bed early.'],
    ['You must to stop at the red light.', 'We should helping each other.', 'You mustn\'t plays with fire.', 'He shoulds go to bed early.'],
    [['You ___ run in the classroom. It\'s dangerous.', ['mustn\'t', 'must', 'should'], 'mustn\'t'], ['We should ___ our hands before meals.', ['wash', 'washing', 'washes'], 'wash'], ['Students ___ wear school uniforms here.', ['must', 'mustn\'t', 'shoulds'], 'must'], ['You look tired. You ___ have a rest.', ['should', 'mustn\'t', 'can\'t'], 'should']],
    [['我们必须遵守规则。', 'We must follow the rules.', ['to', 'follows']], ['你应该多喝水。', 'You should drink more water.', ['drinking', 'shoulds']], ['你不可以在这里游泳。', 'You mustn\'t swim here.', ['swimming', 'to']]],
    ['must', 'should', 'rule']),

  /* ---------------- 初中 m ---------------- */
  g('g:present_perfect', 'm', '现在完成时 have / has done', '过去发生、和现在有关的事，或从过去一直到现在：have / has + 过去分词（seen，done，been）。常和 already、yet、ever、never、for、since 一起用。',
    ['I have finished my homework.', 'She has been to Beijing twice.', 'Have you ever seen a panda?', 'We have lived here for five years.'],
    ['I have finish my homework.', 'She has went to Beijing twice.', 'Have you ever saw a panda?', 'We have lived here since five years.'],
    [['He ___ already eaten lunch.', ['has', 'have', 'is'], 'has'], ['I have never ___ to London.', ['been', 'went', 'go'], 'been'], ['They have known each other ___ 2020.', ['since', 'for', 'ago'], 'since'], ['Have you finished it ___?', ['yet', 'already', 'ago'], 'yet']],
    [['我已经看过这部电影了。', 'I have already seen this film.', ['saw', 'has']], ['她在这里住了三年了。', 'She has lived here for three years.', ['since', 'have']], ['你去过上海吗？', 'Have you ever been to Shanghai?', ['went', 'Did']]],
    ['already', 'ever', 'since', 'yet']),
  g('g:past_continuous', 'm', '过去进行时 was / were doing', '过去某一刻正在做的事：was / were + -ing。常和 when、while、at that time 一起用。',
    ['I was reading when you called me.', 'They were playing football at four yesterday.', 'While she was cooking, the phone rang.', 'What were you doing at that time?'],
    ['I was read when you called me.', 'They was playing football at four yesterday.', 'While she cooking, the phone rang.', 'What you were doing at that time?'],
    [['At eight last night, I ___ watching TV.', ['was', 'were', 'am'], 'was'], ['The children ___ singing when the teacher came in.', ['were', 'was', 'are'], 'were'], ['While I was ___, it began to rain.', ['walking', 'walked', 'walk'], 'walking'], ['What ___ you doing at 9 yesterday?', ['were', 'did', 'are'], 'were']],
    [['你打电话时我正在洗澡。', 'I was having a shower when you called.', ['am', 'were']], ['他们那时正在开会。', 'They were having a meeting at that time.', ['was', 'are']], ['妈妈做饭的时候我在写作业。', 'I was doing homework while Mum was cooking.', ['did', 'were']]],
    ['while', 'moment']),
  g('g:passive', 'm', '被动语态 be + done', '东西「被……」：am / is / are（现在）或 was / were（过去）+ 过去分词。做动作的人用 by 引出。',
    ['English is spoken all over the world.', 'The window was broken by Tom.', 'These cars are made in China.', 'The letter was written last week.'],
    ['English is speak all over the world.', 'The window broken by Tom.', 'These cars are make in China.', 'The letter was wrote last week.'],
    [['The bridge ___ built in 1990.', ['was', 'is', 'were'], 'was'], ['Rice is ___ in the south of China.', ['grown', 'grew', 'grow'], 'grown'], ['The classroom is cleaned ___ the students every day.', ['by', 'with', 'for'], 'by'], ['These books ___ written by Lu Xun.', ['were', 'was', 'are wrote'], 'were']],
    [['这座房子是去年建的。', 'The house was built last year.', ['build', 'is']], ['茶叶在很多国家种植。', 'Tea is grown in many countries.', ['grew', 'are']], ['那幅画是一个孩子画的。', 'The picture was painted by a child.', ['paint', 'with']]],
    ['invent', 'passive', 'built']),
  g('g:to_do', 'm', '动词不定式 want to do / to do 表目的', 'want、hope、decide、plan、would like 后面接 to + 动词原形；表示「为了……」也用 to do。',
    ['I want to be a doctor.', 'She decided to learn the piano.', 'He got up early to catch the bus.', 'Would you like to come with us?'],
    ['I want be a doctor.', 'She decided learning the piano.', 'He got up early for catch the bus.', 'Would you like coming with us?'],
    [['I hope ___ you again.', ['to see', 'seeing', 'see'], 'to see'], ['They plan ___ a trip.', ['to take', 'taking', 'take'], 'to take'], ['She went to the shop ___ some bread.', ['to buy', 'buying', 'buys'], 'to buy'], ['My dream is ___ around the world.', ['to travel', 'travel', 'travels'], 'to travel']],
    [['我想当一名老师。', 'I want to be a teacher.', ['being', 'am']], ['他决定早点睡觉。', 'He decided to go to bed early.', ['going', 'goes']], ['她去图书馆借书。', 'She went to the library to borrow books.', ['borrowing', 'for']]],
    ['decide', 'hope', 'plan']),
  g('g:doing', 'm', '动名词 enjoy doing', 'enjoy、finish、mind、keep、practise、be good at、be interested in 后面接 -ing。-ing 形式也能当主语（Swimming is fun.）。',
    ['I enjoy reading stories.', 'She is good at drawing.', 'Would you mind opening the window?', 'Swimming is good for our health.'],
    ['I enjoy to read stories.', 'She is good at draw.', 'Would you mind open the window?', 'Swim is good for our health.'],
    [['He finished ___ his homework at nine.', ['doing', 'to do', 'do'], 'doing'], ['I am interested in ___ stamps.', ['collecting', 'collect', 'to collect'], 'collecting'], ['Keep ___, and you will win!', ['trying', 'try', 'to try'], 'trying'], ['___ English every day is important.', ['Reading', 'Read', 'Reads'], 'Reading']],
    [['我喜欢听音乐。', 'I enjoy listening to music.', ['listen', 'to listen']], ['她擅长跳舞。', 'She is good at dancing.', ['dance', 'to']], ['他不停地笑。', 'He kept laughing.', ['laugh', 'to']]],
    ['enjoy', 'mind', 'practise']),
  g('g:if_first', 'm', 'if 条件句：主将从现', '「如果……就会……」：if 句子用一般现在时，另一半用 will + 动词原形。',
    ['If it rains tomorrow, we will stay at home.', 'If you study hard, you will pass the exam.', 'I will tell him if I see him.', 'If she comes, I will be very happy.'],
    ['If it will rain tomorrow, we will stay at home.', 'If you study hard, you pass will the exam.', 'I will tell him if I will see him.', 'If she came, I will be very happy.'],
    [['If it ___ sunny tomorrow, we will go hiking.', ['is', 'will be', 'was'], 'is'], ['If you hurry, you ___ catch the train.', ['will', 'are', 'did'], 'will'], ['I will call you if I ___ time.', ['have', 'will have', 'had'], 'have'], ['If he ___ hard, he will win.', ['works', 'will work', 'worked'], 'works']],
    [['如果你努力，你就会成功。', 'If you try hard, you will succeed.', ['will', 'tried']], ['如果明天下雨，我就不去了。', 'If it rains tomorrow, I won\'t go.', ['will', 'rained']], ['如果我看到她，我会告诉她。', 'I will tell her if I see her.', ['saw', 'will']]],
    ['if', 'unless', 'succeed']),
  g('g:relative_who_which', 'm', '定语从句 who / which / that', '用一个句子修饰前面的名词：人用 who 或 that，东西用 which 或 that。',
    ['The girl who is singing is my sister.', 'This is the book which I bought yesterday.', 'I like people that are kind.', 'The cake that she made was delicious.'],
    ['The girl which is singing is my sister.', 'This is the book who I bought yesterday.', 'I like people they are kind.', 'The cake she made it was delicious.'],
    [['The man ___ lives next door is a doctor.', ['who', 'which', 'what'], 'who'], ['I lost the pen ___ my father gave me.', ['which', 'who', 'what'], 'which'], ['He is the boy ___ won the race.', ['that', 'which', 'where'], 'that'], ['Where is the bike ___ you bought?', ['that', 'who', 'what'], 'that']],
    [['帮助我的那个女孩叫莉莉。', 'The girl who helped me is Lily.', ['which', 'what']], ['这是我最喜欢的歌。', 'This is the song that I like best.', ['who', 'what']], ['他住的房子很旧。', 'The house which he lives in is old.', ['who', 'what']]],
    ['which', 'whose', 'neighbour']),
  g('g:object_clause', 'm', '宾语从句：语序用陈述句', 'I know / I think / Can you tell me 后面接一个完整的句子。里面就算是问句，也要用陈述句的语序（主语在前）。',
    ['I think that he is right.', 'Can you tell me where the station is?', 'I don\'t know what she wants.', 'He asked me if I liked music.'],
    ['Can you tell me where is the station?', 'I don\'t know what does she want.', 'He asked me did I like music.', 'Do you know when will the film start?'],
    [['Can you tell me where ___?', ['the post office is', 'is the post office', 'the post office'], 'the post office is'], ['I don\'t know ___ he will come.', ['when', 'what', 'which'], 'when'], ['She asked me ___ I could swim.', ['if', 'what', 'that'], 'if'], ['I think ___ English is useful.', ['that', 'what', 'if'], 'that']],
    [['我觉得她是对的。', 'I think she is right.', ['does', 'what']], ['你知道他住在哪里吗？', 'Do you know where he lives?', ['does', 'live']], ['请告诉我现在几点了。', 'Please tell me what time it is.', ['is', 'does']]],
    ['wonder', 'whether', 'explain']),
  g('g:adverb_ly', 'm', '形容词和副词：careful → carefully', '形容词修饰名词或放在 be 后面（a careful boy，He is careful.）；副词修饰动词，多数在形容词后加 ly（He drives carefully.）。good 的副词是 well，fast、hard 不变。',
    ['She is a careful driver.', 'She drives carefully.', 'He speaks English well.', 'The old man walked slowly.'],
    ['She drives careful.', 'He speaks English good.', 'He runs very quick.', 'She is a carefully driver.'],
    [['Please speak ___.', ['loudly', 'loud', 'loudness'], 'loudly'], ['He did ___ in the test.', ['well', 'good', 'goodly'], 'well'], ['The music sounds ___.', ['beautiful', 'beautifully', 'beauty'], 'beautiful'], ['She works very ___.', ['hard', 'hardly', 'harded'], 'hard']],
    [['他安静地坐着。', 'He sat quietly.', ['quiet']], ['她歌唱得很好。', 'She sings very well.', ['good']], ['小心地过马路。', 'Cross the road carefully.', ['careful']]],
    ['careful', 'quietly', 'slowly']),
  g('g:too_enough', 'm', 'too … to / … enough to / so … that', 'too + 形容词 + to do「太……而不能」；形容词 + enough to do「足够……可以」；so + 形容词 + that 句子「如此……以至于」。',
    ['He is too young to go to school.', 'She is old enough to ride a bike.', 'The box is so heavy that I can\'t carry it.', 'The water is too cold to swim in.'],
    ['He is too young to not go to school.', 'She is enough old to ride a bike.', 'The box is very heavy that I can\'t carry it.', 'The water is so cold to swim in.'],
    [['The tea is ___ hot to drink.', ['too', 'so', 'enough'], 'too'], ['He is tall ___ to reach the shelf.', ['enough', 'too', 'so'], 'enough'], ['It was ___ late that the shops were closed.', ['so', 'too', 'enough'], 'so'], ['She is too tired ___ walk on.', ['to', 'that', 'for'], 'to']],
    [['这条河太深了，不能游泳。', 'The river is too deep to swim in.', ['so', 'that']], ['他够大了，可以自己穿衣服。', 'He is old enough to dress himself.', ['too', 'enough old']], ['她太累了，很快就睡着了。', 'She was so tired that she fell asleep quickly.', ['too', 'to']]],
    ['enough', 'heavy', 'asleep']),

  /* ---------------- 高中 h ---------------- */
  g('g:past_perfect', 'h', '过去完成时 had done', '「过去的过去」：在过去某个时间或动作之前已经完成的事，用 had + 过去分词。常和 by、before、when 一起用。',
    ['When we got there, the film had started.', 'By last year, she had learned 2,000 words.', 'He said he had lost his key.', 'I had never seen snow before I went to Harbin.'],
    ['When we got there, the film has started.', 'By last year, she had learn 2,000 words.', 'He said he has lost his key.', 'I had never saw snow before I went to Harbin.'],
    [['By the time I arrived, the train ___.', ['had left', 'has left', 'leaves'], 'had left'], ['She told me she ___ finished the work.', ['had', 'has', 'have'], 'had'], ['By the end of last term, we ___ ten books.', ['had read', 'have read', 'read'], 'had read'], ['I realised that I ___ my umbrella at home.', ['had left', 'leave', 'have left'], 'had left']],
    [['我到的时候他已经走了。', 'He had gone when I arrived.', ['has', 'have']], ['她说她已经看过那本书了。', 'She said she had read that book.', ['has', 'reads']], ['到去年底我们已经种了一百棵树。', 'By the end of last year we had planted 100 trees.', ['have', 'plant']]],
    ['realise', 'previous', 'term']),
  g('g:second_conditional', 'h', '虚拟语气：与现在事实相反', '「要是……就好了 / 就会……」（其实不是这样）：if 句子用过去式（be 一律用 were），另一半用 would / could + 动词原形。',
    ['If I were a bird, I would fly to you.', 'If I had more time, I would learn to paint.', 'If she knew the answer, she would tell us.', 'What would you do if you won a prize?'],
    ['If I am a bird, I would fly to you.', 'If I had more time, I will learn to paint.', 'If she knows the answer, she would told us.', 'What will you do if you won a prize?'],
    [['If I ___ you, I would say sorry.', ['were', 'am', 'will be'], 'were'], ['If he had wings, he ___ fly.', ['could', 'can', 'will'], 'could'], ['If we ___ a car, we would drive to the sea.', ['had', 'have', 'will have'], 'had'], ['She would buy it if it ___ cheaper.', ['were', 'is', 'will be'], 'were']],
    [['如果我是你，我就会接受。', 'If I were you, I would accept it.', ['am', 'will']], ['要是我有钱，我会环游世界。', 'If I had money, I would travel around the world.', ['have', 'will']], ['如果他在这儿，他会帮我们。', 'If he were here, he would help us.', ['is', 'will']]],
    ['would', 'imagine', 'otherwise']),
  g('g:wish', 'h', 'I wish … 表示愿望', '对现在的愿望：I wish + 过去式（be 用 were）；对过去的遗憾：I wish + had done；希望别人将来做：I wish … would。',
    ['I wish I were taller.', 'I wish I had studied harder last year.', 'I wish it would stop raining.', 'She wishes she could speak French.'],
    ['I wish I am taller.', 'I wish I study harder last year.', 'I wish it will stop raining.', 'She wishes she can speak French.'],
    [['I wish I ___ fly like a bird.', ['could', 'can', 'will'], 'could'], ['I wish I ___ the bus this morning. (其实没赶上)', ['had caught', 'caught', 'catch'], 'had caught'], ['He wishes he ___ rich.', ['were', 'is', 'be'], 'were'], ['I wish you ___ be quiet.', ['would', 'will', 'are'], 'would']],
    [['我希望我会游泳。', 'I wish I could swim.', ['can', 'will']], ['真希望我昨天听了你的话。', 'I wish I had listened to you yesterday.', ['have', 'listen']], ['他希望自己是个超人。', 'He wishes he were a superman.', ['is', 'are']]],
    ['wish', 'regret', 'rather']),
  g('g:relative_adv', 'h', '定语从句 where / when / whose', '修饰地点用 where，修饰时间用 when，「……的」用 whose（a boy whose father is a pilot）。',
    ['This is the village where I was born.', 'I still remember the day when we first met.', 'He has a friend whose father is a pilot.', 'The hotel where we stayed was very clean.'],
    ['This is the village which I was born.', 'I still remember the day where we first met.', 'He has a friend who father is a pilot.', 'The hotel when we stayed was very clean.'],
    [['This is the school ___ my mother teaches.', ['where', 'which', 'when'], 'where'], ['I will never forget the year ___ I joined the army.', ['when', 'where', 'which'], 'when'], ['The girl ___ bag was lost is crying.', ['whose', 'who', 'which'], 'whose'], ['Do you know the park ___ they often play?', ['where', 'which', 'whose'], 'where']],
    [['这是我住过的城市。', 'This is the city where I lived.', ['which', 'when']], ['我记得下雪的那天。', 'I remember the day when it snowed.', ['where', 'which']], ['那个头发很长的女孩是我同学。', 'The girl whose hair is long is my classmate.', ['who', 'which']]],
    ['tradition', 'whose', 'remember']),
  g('g:noun_clause_what', 'h', '名词性从句 what / that / whether', '一个句子可以当主语或宾语：what 本身就是「……的东西」（What he said is true.）；that 只起连接作用；whether 表示「是否」。',
    ['What he said is true.', 'That she passed the exam made us happy.', 'Whether we go depends on the weather.', 'This is what I want.'],
    ['That he said is true.', 'What she passed the exam made us happy.', 'If we go depends on the weather.', 'This is that I want.'],
    [['___ you need is more practice.', ['What', 'That', 'Which'], 'What'], ['___ the earth is round is a fact.', ['That', 'What', 'Whether'], 'That'], ['I am not sure ___ he will come.', ['whether', 'what', 'that'], 'whether'], ['Show me ___ you have bought.', ['what', 'that', 'which'], 'what']],
    [['他做的事让我们吃惊。', 'What he did surprised us.', ['That', 'Which']], ['问题是我们没有时间。', 'The problem is that we have no time.', ['what', 'whether']], ['她是否会来还不清楚。', 'Whether she will come is not clear.', ['If', 'What']]],
    ['evidence', 'whether', 'depend']),
  g('g:participle', 'h', '分词作定语和状语 -ing / -ed', '-ing 表示「主动、正在」（a running boy，Hearing the news, she cried.）；-ed 表示「被动、已经」（a broken cup，Seen from the hill, the city looks small.）。excited 说人的感受，exciting 说事物让人怎样。',
    ['The boy standing at the door is my brother.', 'Hearing the news, she burst into tears.', 'This is a book written for children.', 'Seen from the hill, the town looks beautiful.'],
    ['The boy stood at the door is my brother.', 'Heard the news, she burst into tears.', 'This is a book writing for children.', 'Seeing from the hill, the town looks beautiful.'],
    [['The film was so ___ that we watched it twice.', ['exciting', 'excited', 'excite'], 'exciting'], ['We were ___ at the news.', ['surprised', 'surprising', 'surprise'], 'surprised'], ['___ the street, you must be careful.', ['Crossing', 'Crossed', 'Cross'], 'Crossing'], ['The window ___ by Tom has been repaired.', ['broken', 'breaking', 'broke'], 'broken']],
    [['坐在窗边的女孩是我的同桌。', 'The girl sitting by the window is my deskmate.', ['sat', 'sits']], ['这是一辆中国制造的汽车。', 'This is a car made in China.', ['making', 'makes']], ['听到敲门声，他站了起来。', 'Hearing a knock, he stood up.', ['Heard', 'Hear']]],
    ['bored', 'excited', 'surprised']),
  g('g:it_is_that', 'h', '强调句 It is … that …', '想强调句子里的某一部分，就放进 It is / was … that … 中间（强调人也可以用 who）。去掉 It is 和 that，剩下的仍是完整的句子。',
    ['It was Tom that broke the window.', 'It is in the morning that I read English.', 'It was in this room that we first met.', 'It is you who are wrong.'],
    ['It was Tom which broke the window.', 'It is in the morning which I read English.', 'It was this room that we first met.', 'It is you that is wrong.'],
    [['It was in 2008 ___ the Olympics were held in Beijing.', ['that', 'when', 'which'], 'that'], ['It is the teacher ___ helps us most.', ['who', 'which', 'what'], 'who'], ['It ___ yesterday that I saw him.', ['was', 'is', 'were'], 'was'], ['It was at the gate ___ we waited for you.', ['that', 'where', 'which'], 'that']],
    [['正是她帮助了我。', 'It was she that helped me.', ['which', 'what']], ['我正是在公园里找到钥匙的。', 'It was in the park that I found the key.', ['where', 'which']], ['正是努力让我们成功。', 'It is hard work that makes us succeed.', ['what', 'which']]],
    ['stress', 'emphasis', 'focus']),
  g('g:inversion', 'h', '倒装句 Never / Only … / So do I', 'never、seldom、hardly、not only、only + 时间或方式放在句首时，后面用问句的语序（助动词在主语前）。「我也是」：So do I / So am I；「我也不」：Neither do I。',
    ['Never have I seen such a beautiful place.', 'Only then did I understand her.', '— I like music. — So do I.', 'Not only does he sing well, but he also dances well.'],
    ['Never I have seen such a beautiful place.', 'Only then I did understand her.', '— I like music. — So I do.', 'Not only he sings well, but he also dances well.'],
    [['Seldom ___ he go out at night.', ['does', 'do', 'is'], 'does'], ['— Tom can swim. — So ___ I.', ['can', 'do', 'am'], 'can'], ['— I am not tired. — Neither ___ I.', ['am', 'do', 'can'], 'am'], ['Only in this way ___ we solve the problem.', ['can', 'we can', 'do'], 'can']],
    [['我从来没有这么开心过。', 'Never have I been so happy.', ['I', 'has']], ['我也喜欢熊猫。', 'So do I.', ['am', 'I']], ['只有到那时他才明白。', 'Only then did he understand.', ['he', 'understood']]],
    ['indeed', 'seldom', 'neither']),
  g('g:non_finite_purpose', 'h', '非谓语：to do / doing / done 作状语', '表目的用 to do（in order to）；表主动、同时发生用 doing；表被动用 done。分词的逻辑主语必须和句子的主语一致。',
    ['To catch the early bus, he got up at five.', 'Walking along the river, I saw an old friend.', 'Given more time, we could do it better.', 'She stood there, waiting for the bus.'],
    ['Catch the early bus, he got up at five.', 'Walked along the river, I saw an old friend.', 'Giving more time, we could do it better.', 'Walking along the river, a dog bit me.'],
    [['___ the exam, she studied day and night.', ['To pass', 'Passed', 'Pass'], 'To pass'], ['___ by the teacher, the boy felt proud.', ['Praised', 'Praising', 'To praise'], 'Praised'], ['He sat there, ___ a newspaper.', ['reading', 'read', 'to reading'], 'reading'], ['___ the top, we had a rest.', ['Reaching', 'Reached', 'To reached'], 'Reaching']],
    [['为了赶上火车，他跑得很快。', 'To catch the train, he ran fast.', ['Catching', 'Caught']], ['她笑着走进了房间。', 'She came into the room, smiling.', ['smiled', 'smile']], ['被雨淋湿了，他们决定回家。', 'Caught in the rain, they decided to go home.', ['Catching', 'To catch']]],
    ['approach', 'purpose', 'praise']),
];

/** the bank's words: id → band and learning order */
function bankWords() {
  const k = JSON.parse(readFileSync('public/content/knowledge.json', 'utf8'));
  return new Map(k.words.map(w => [w.id, w]));
}
/** the gate word: a word of the point's own band (a lower-band word counts as known for a child who starts higher, so
   every grammar point of the start band would come at once). The listed words first, then the words its sentences use,
   the one learnt earliest in the band. */
function gateOf(x, bank) {
  const toks = [...x.needs, ...[...x.examples, ...x.make.map(m => m[1])].join(' ').toLowerCase().match(/[a-z]+/g)];
  const same = [...new Set(toks)].map(t => bank.get(`w:${t}`)).filter(w => w && w.band === x.band);
  const listed = same.filter(w => x.needs.includes(w.en));
  return (listed[0] ?? same.sort((a, b) => a.order - b.order)[0])?.id;
}

async function main() {
  const bank = bankWords();
  const ws_rows = GRAMMAR.map((x, i) => {
    const gate = gateOf(x, bank), requires = gate ? [gate] : [];
    if (!gate) console.warn(`${x.id}: no ${x.band} word in its sentences — it enters with its band`);
    return {
      id: x.id, title: x.title, explain: x.explain, examples: x.examples.join('|'), wrongs: x.wrongs.join('|'),
      choices: JSON.stringify(x.choices.map(([q, options, answer]) => ({ q, options, answer }))),
      make: JSON.stringify(x.make.map(([zh, s, extra]) => ({ zh, chunks: s.split(' '), extra }))),
      requires: requires.join('|'), band: x.band, order: 100 + i,
    };
  });
  mkdirSync('assets/content-src/knowledge', { recursive: true });
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('grammar', { views: [{ state: 'frozen', ySplit: 1 }] });
  const cols = ['id', 'title', 'explain', 'examples[]', 'wrongs[]', 'choices{}', 'make{}', 'requires[]', 'band', 'order'];
  ws.columns = cols.map(c => ({ header: c, key: c.replace(/(\[\]|\{\})$/, ''), width: c === 'explain' ? 50 : 18 }));
  ws.getRow(1).font = { bold: true };
  ws_rows.forEach(r => ws.addRow(r));
  await wb.xlsx.writeFile('assets/content-src/knowledge/grammar.xlsx');
  console.log(`grammar.xlsx: ${ws_rows.length} grammar points`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1].replace(/\\/g, '/').replace(/^\/([a-z]):/i, '$1:') || process.argv[1]?.endsWith('seed-grammar.mjs')) await main();
