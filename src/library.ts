import type {ReadingArticle,ArticleQuiz} from './reading.js';

/* 12 built-in practice articles for the reading module.
   Fables are original retellings of public-domain Aesop material; the rest are original texts. */
export const LIBRARY_ARTICLES:ReadingArticle[]=[
 {version:1,id:'builtin-01',title:'The Bear and the Two Travelers',kind:'daily',level:'A2',paragraphs:[
  'Two friends were walking through a forest one morning. They talked and laughed all the way. Then a big brown bear came out from behind the trees.',
  'One man ran to a tree and climbed up high. The other man could not climb. He fell down on the ground and held his breath. He did not move. The bear came close and smelled his face and his ears. Then it walked away slowly.',
  'The first man came down from the tree. "What did the bear say to you?" he asked. The second man said, "It told me this. Choose friends who stay with you when you are in danger."'
 ],wordCount:109,source:{type:'builtin',license:'public-domain',note:'Aesop fable, retold'},createdAt:1760000000000,tags:['fable','friendship']},

 {version:1,id:'builtin-02',title:'The Fox and the Grapes',kind:'daily',level:'A2',paragraphs:[
  'One hot afternoon, a fox walked through a garden. He was thirsty. He looked up and saw some big purple grapes on a tall branch. They looked cool and sweet.',
  'The fox jumped and jumped. Each time, his nose missed the grapes. He tried again, higher this time. Still the grapes stayed above him. His legs were tired and his mouth was dry. At last he stopped and sat down.',
  'The fox looked at the grapes and said, "They are probably sour. I do not want them." Then he walked away. It is easy to say you do not want what you cannot have.'
 ],wordCount:104,source:{type:'builtin',license:'public-domain',note:'Aesop fable, retold'},createdAt:1760000000000,tags:['fable','attitude']},

 {version:1,id:'builtin-03',title:'The Lost Umbrella',kind:'daily',level:'A2',paragraphs:[
  'It was raining when the woman finished work. She looked for her blue umbrella in her bag, but it was not there. She looked under her desk and behind the door. Nothing.',
  'A young man from the next office saw her. He had two umbrellas in his hand. "Take this one," he said. "You can bring it back tomorrow." She smiled and said thank you.',
  'The next morning, she put the umbrella on his desk with a small note. "Thank you for helping me," she wrote. A week later, she bought a second umbrella and kept it in her bag. Now she can help someone too.'
 ],wordCount:106,source:{type:'builtin',license:'original',note:'Original practice text'},createdAt:1760000000000,tags:['kindness','everyday']},

 {version:1,id:'builtin-04',title:'The Crow and the Pitcher',kind:'daily',level:'B1',paragraphs:[
  'A crow was flying on a very hot day. She was thirsty. She looked everywhere for water. At last, she saw a tall glass pitcher near a wall. There was water at the bottom, but the pitcher was almost empty.',
  'The crow put her beak into the pitcher. The water was too low. She could not reach it. She tried to push the pitcher over, but it was too heavy. She sat and thought for a while.',
  'Then the crow had an idea. She picked up small stones from the ground and dropped them into the pitcher, one by one. Slowly, the water rose. Soon she could drink. Small steps can solve a big problem.'
 ],wordCount:115,source:{type:'builtin',license:'public-domain',note:'Aesop fable, retold'},createdAt:1760000000000,tags:['fable','problem-solving']},

 {version:1,id:'builtin-05',title:'The Tortoise and the Hare',kind:'daily',level:'B1',paragraphs:[
  'A hare liked to laugh at a slow tortoise. "You are so slow," he said. "I can run three times around the hill before you reach the gate." The tortoise looked at him and said, "Then let us have a race."',
  'They started together. The hare ran fast and was soon far ahead. He looked back and could not see the tortoise. "I have time for a short sleep," he thought. He lay down under a tree and closed his eyes.',
  'The tortoise kept walking. Step after step, she did not stop. The sun moved across the sky. When the hare opened his eyes, he saw the tortoise near the gate. He ran as fast as he could, but it was too late. Slow and steady can still win.'
 ],wordCount:129,source:{type:'builtin',license:'public-domain',note:'Aesop fable, retold'},createdAt:1760000000000,tags:['fable','patience']},

 {version:1,id:'builtin-06',title:'First Day at the Office',kind:'work',level:'A2',paragraphs:[
  'On his first day at a new office, a young man did not know anyone. He sat at his desk and read his emails. People walked past and said hello, but everyone was busy.',
  'At lunch, a woman stopped by his desk. "Do you want to eat with us?" she asked. He said yes. In the kitchen, four people talked about the weekend, the weather, and a funny film. He listened and smiled.',
  'In the afternoon, he asked one small question about a form. A man next to him helped him for ten minutes. On the bus home, he felt better. A new place is easier when you say yes to lunch.'
 ],wordCount:112,source:{type:'builtin',license:'original',note:'Original practice text'},createdAt:1760000000000,tags:['workplace','new-start']},

 {version:1,id:'builtin-07',title:'The Long Meeting',kind:'work',level:'A2',paragraphs:[
  'The meeting started at nine. By ten, people were still talking about small problems. The room was warm. Two people looked at their phones under the table.',
  'Then a woman raised her hand. "Can we choose the three most important problems?" she asked. "Everything else can wait for next week." The room went quiet. The manager nodded and wrote three lines on the board.',
  'The meeting ended at half past ten. Everyone left with a clear task. People walked back to their desks and started work at once. A good question can save an hour. Sometimes the best speaker is the one who asks, not the one who talks the most.'
 ],wordCount:111,source:{type:'builtin',license:'original',note:'Original practice text'},createdAt:1760000000000,tags:['workplace','meetings']},

 {version:1,id:'builtin-08',title:'A Note Before the Deadline',kind:'work',level:'B1',paragraphs:[
  'The report was due on Friday. On Thursday afternoon, a junior staff member found a mistake in the numbers. She was not sure if she should tell anyone. The senior manager had already checked the file and said it was ready.',
  'She took a deep breath and knocked on his door. "I think page four is wrong," she said. "May I show you?" He looked at the page for a long moment. Then he called the whole team into the room.',
  'They found two more small errors and fixed them before six in the evening. On Friday, the report went out on time. The manager thanked her in front of everyone. Speaking up is not always easy, but it is part of good work.'
 ],wordCount:124,source:{type:'builtin',license:'original',note:'Original practice text'},createdAt:1760000000000,tags:['workplace','courage']},

 {version:1,id:'builtin-09',title:'Learning to Say No',kind:'work',level:'B1',paragraphs:[
  'For a long time, a designer in a small company said yes to every request. If someone needed a poster by Monday, she said yes. If a client wanted one more change, she said yes again. She worked late almost every night.',
  'One Friday, her manager asked her to join a new project. She wanted to help, but her week was already full. This time, she stopped and thought before she spoke. "I can start on Monday," she said, "but I cannot finish this week. Which task is more important to you?"',
  'Her manager chose one. They moved the other task to the next month. Nothing broke. Saying no is not the same as being unkind. It can be a calm and honest way to do good work.'
 ],wordCount:128,source:{type:'builtin',license:'original',note:'Original practice text'},createdAt:1760000000000,tags:['workplace','boundaries']},

 {version:1,id:'builtin-10',title:'The Quiet Idea',kind:'work',level:'B1',paragraphs:[
  'Every Monday, the team met in a small room to plan the week. The loudest person always spoke first. He had good ideas, but he also filled every silence. The others waited and said little.',
  'One Monday, the team leader tried something new. Before the meeting, everyone wrote their best idea on a card. Then she read the cards out loud without names. One card had a simple plan that would save the team two hours a week.',
  'Nobody knew who wrote it. A quiet woman at the back smiled. From that week on, the team began every meeting with cards. Good ideas do not always arrive with a loud voice.'
 ],wordCount:111,source:{type:'builtin',license:'original',note:'Original practice text'},createdAt:1760000000000,tags:['workplace','teamwork']},

 {version:1,id:'builtin-11',title:'Why We Tell Old Stories',kind:'culture',level:'B1',paragraphs:[
  'Long before books, people told stories at night. Families sat together and passed the same stories from parent to child. The stories were short and easy to remember. Many of them were about animals that could talk.',
  'In these old stories, a small animal often wins against a big one. A slow tortoise beats a fast hare. A little mouse helps a strong lion. The story is simple, but the idea stays with the listener for years.',
  'Today, we can read those stories in many languages. They are very old, and they still work. We still tell them because they ask a question we all know: how should I live with other people? A good story is a small tool for thinking.'
 ],wordCount:122,source:{type:'builtin',license:'original',note:'Original practice text'},createdAt:1760000000000,tags:['culture','storytelling']},

 {version:1,id:'builtin-12',title:'The North Wind and the Sun',kind:'general',level:'A2',paragraphs:[
  'The North Wind and the Sun were talking one day. The wind said, "I am stronger than you." The sun said nothing. Just then, a man walked along the road in a warm coat.',
  'The wind said, "Let us test our strength. The one who can make that man take off his coat is the winner." The sun agreed. The wind blew first. He blew hard and cold, but the man pulled his coat closer.',
  'Then the sun began to shine. The day grew warm. The man opened his coat, then took it off and carried it. The sun did not need to shout. Warmth can do what force cannot.'
 ],wordCount:110,source:{type:'builtin',license:'public-domain',note:'Aesop fable, retold'},createdAt:1760000000000,tags:['fable','gentleness']}
];

export const LIBRARY_QUIZZES:Record<string,ArticleQuiz>={
 'builtin-01':{version:1,articleId:'builtin-01',generatedAt:1760000000000,source:'builtin',questions:[
  {id:'q1',type:'main',prompt:'这个故事主要告诉我们什么？',options:['Good friends stay with you when you are in danger.','Bears are friendly animals in the forest.','Climbing trees is the best way to travel.','It is safe to sleep on the ground in a forest.'],answerIndex:0,evidenceParagraph:2,explanation:'最后一段点明主旨：危险时仍留在你身边的朋友，才是值得选择的朋友。'},
  {id:'q2',type:'detail',prompt:'熊走近躺在地上的那个男人时，做了什么？',options:['It pulled him into the trees.','It smelled his face and his ears.','It gave a loud cry.','It took his bag away.'],answerIndex:1,evidenceParagraph:1,explanation:'第二段写到熊走近后闻了闻他的脸和耳朵，然后慢慢走开。'},
  {id:'q3',type:'vocab',prompt:'文中 "held his breath" 的意思最接近：',options:['大声喊叫','慢慢呼吸','屏住呼吸','喘不过气'],answerIndex:2,evidenceParagraph:1,explanation:'hold one\'s breath 表示屏住呼吸；文中他躺在地上不动，靠屏住呼吸躲过熊。'}
 ]},

 'builtin-02':{version:1,articleId:'builtin-02',generatedAt:1760000000000,source:'builtin',questions:[
  {id:'q1',type:'main',prompt:'这个故事主要想说明什么？',options:['People often say they do not want what they cannot have.','Foxes like purple fruit more than any other food.','Hot afternoons are not good for walking.','Grapes that grow high are always sweeter.'],answerIndex:0,evidenceParagraph:2,explanation:'狐狸够不到葡萄，就说葡萄是酸的；最后一句点出这种心理。'},
  {id:'q2',type:'detail',prompt:'狐狸为什么不再跳了？',options:['He found another bunch of grapes.','Someone called him away.','He was tired and still could not reach the grapes.','He wanted to sleep under the tree.'],answerIndex:2,evidenceParagraph:1,explanation:'第二段写他腿累了、嘴也干了，最后停了下来，说明他又累又够不到。'},
  {id:'q3',type:'vocab',prompt:'文中 "sour" 的意思是：',options:['甜的','酸的','凉的','圆的'],answerIndex:1,evidenceParagraph:2,explanation:'sour 意为“酸的”；狐狸说葡萄大概是酸的。'}
 ]},

 'builtin-03':{version:1,articleId:'builtin-03',generatedAt:1760000000000,source:'builtin',questions:[
  {id:'q1',type:'main',prompt:'这个故事主要讲什么？',options:['It is better to go home early on a rainy day.','It is easy to lose things under a desk in an office.','Blue umbrellas are the best choice for the rain.','A small act of help can be passed on to others.'],answerIndex:3,evidenceParagraph:2,explanation:'最后一段写她买了第二把伞，准备以后也能帮助别人，说明善意会传递。'},
  {id:'q2',type:'detail',prompt:'那位年轻男子为什么把伞借给她？',options:['Because he had two umbrellas with him.','Because they lived in the same building.','Because she promised to pay him.','Because his umbrella was broken.'],answerIndex:0,evidenceParagraph:1,explanation:'第二段明确写到“他手里有两把伞”，所以借给她一把。'},
  {id:'q3',type:'vocab',prompt:'文中 "note" 指的是：',options:['一段音乐','一个笔记本','一张便条','一条新闻'],answerIndex:2,evidenceParagraph:2,explanation:'她把伞放在桌上，并附上一张写有感谢话的便条，所以 note 指“便条”。'}
 ]},

 'builtin-04':{version:1,articleId:'builtin-04',generatedAt:1760000000000,source:'builtin',questions:[
  {id:'q1',type:'main',prompt:'这个故事主要告诉我们什么？',options:['Small steps can solve a big problem.','Crows do not like to drink water.','A glass pitcher is too heavy to move.','It is best to stay at home on a hot day.'],answerIndex:0,evidenceParagraph:2,explanation:'乌鸦一颗一颗地丢石子，水位慢慢升高；最后一句点明主旨。'},
  {id:'q2',type:'detail',prompt:'乌鸦是怎样让水位升高的？',options:['She pushed the pitcher over.','She called other birds for help.','She used her wings to move the water.','She dropped small stones into the pitcher.'],answerIndex:3,evidenceParagraph:2,explanation:'第三段写她把地上的小石子一颗颗丢进瓶子里，水就升上来了。'},
  {id:'q3',type:'vocab',prompt:'文中 "At last" 的意思是：',options:['突然','最后','一开始','同时'],answerIndex:1,evidenceParagraph:0,explanation:'at last 表示“最后、终于”，文中指她找了很久之后终于看到水罐。'}
 ]},

 'builtin-05':{version:1,articleId:'builtin-05',generatedAt:1760000000000,source:'builtin',questions:[
  {id:'q1',type:'main',prompt:'这个故事最好的寓意是什么？',options:['Fast runners always win.','A good sleep helps you win a race.','Slow and steady effort can still win.','A hare is smarter than a tortoise.'],answerIndex:2,evidenceParagraph:2,explanation:'乌龟不停向前，兔子睡过头；最后一句“Slow and steady can still win”就是寓意。'},
  {id:'q2',type:'detail',prompt:'兔子在比赛途中做了什么？',options:['He ran home for food.','He helped the tortoise carry water.','He ran three times around the hill.','He lay down under a tree and slept.'],answerIndex:3,evidenceParagraph:1,explanation:'第二段写兔子觉得自己时间够，就躺在树下闭眼睡了。'},
  {id:'q3',type:'inference',prompt:'从故事看，兔子输掉比赛的主要原因是什么？',options:['He was too sure of himself and stopped to rest.','He ran in the wrong direction.','He was hurt on the way.','The tortoise ran faster than the hare.'],answerIndex:0,evidenceParagraph:1,explanation:'兔子因为领先就放心睡觉，是过度自信导致失败；文中并没有说他跑错方向或受伤。'}
 ]},

 'builtin-06':{version:1,articleId:'builtin-06',generatedAt:1760000000000,source:'builtin',questions:[
  {id:'q1',type:'main',prompt:'这篇文章主要想说什么？',options:['You should go home early on your first day.','Accepting an invitation makes a new place easier.','The office kitchen is too small for the team.','New workers should not ask questions.'],answerIndex:1,evidenceParagraph:2,explanation:'他接受午饭邀请、又开口问了一个小问题，一天下来感觉好多了，最后一句总结了这一点。'},
  {id:'q2',type:'detail',prompt:'午饭时那位女士做了什么？',options:['She asked him to help with a form.','She showed him the whole building.','She invited him to eat with the group.','She introduced him to a client.'],answerIndex:2,evidenceParagraph:1,explanation:'第二段写那位女士来到他桌前，问他是否愿意和大家一起吃饭。'},
  {id:'q3',type:'vocab',prompt:'文中 "stopped by" 的意思最接近：',options:['顺路过来','停下来休息','挡住去路','取消约定'],answerIndex:0,evidenceParagraph:1,explanation:'stop by 表示“顺便走访、顺路过来”，文中指她走到他的桌前。'}
 ]},

 'builtin-07':{version:1,articleId:'builtin-07',generatedAt:1760000000000,source:'builtin',questions:[
  {id:'q1',type:'main',prompt:'这篇文章主要说明什么？',options:['Meetings should always start at nine in the morning.','A manager should not write on the board.','Looking at your phone in a meeting is normal.','A good question can make a meeting shorter.'],answerIndex:3,evidenceParagraph:2,explanation:'一句提问把讨论收窄到三个重点，会议提前结束，最后一段点明主旨。'},
  {id:'q2',type:'detail',prompt:'那位女士提出了什么建议？',options:['Choosing the three most important problems first.','Moving the meeting to the afternoon.','Letting everyone speak for an hour.','Cancelling the meeting next week.'],answerIndex:0,evidenceParagraph:1,explanation:'她举手建议先选出三个最重要的问题，其余的下周再说。'},
  {id:'q3',type:'vocab',prompt:'文中 "nodded" 的意思是：',options:['摇头','叹气','点头','鼓掌'],answerIndex:2,evidenceParagraph:1,explanation:'nod 表示“点头”，文中经理点头同意，并在白板上写下三条。'}
 ]},

 'builtin-08':{version:1,articleId:'builtin-08',generatedAt:1760000000000,source:'builtin',questions:[
  {id:'q1',type:'main',prompt:'这篇文章主要告诉我们什么？',options:['Reports should never be sent on a Friday.','Speaking up about a mistake is part of good work.','New staff should not read old files.','A manager is always right about the numbers.'],answerIndex:1,evidenceParagraph:2,explanation:'她说出问题后，团队及时改好错误并按时提交；最后一句点明“说出来”也是工作的一部分。'},
  {id:'q2',type:'detail',prompt:'她在报告里发现了什么问题？',options:['A page was missing from the file.','The file name was wrong.','The report was too long.','The numbers on page four were wrong.'],answerIndex:3,evidenceParagraph:1,explanation:'她敲门后说“我觉得第四页有问题”，指的是那页的数字。'},
  {id:'q3',type:'inference',prompt:'从经理的反应可以看出什么？',options:['He was willing to listen to a junior colleague.','He already knew about the error but did not want to fix it.','He thought the report was not important.','He did not want to check the file again.'],answerIndex:0,evidenceParagraph:1,explanation:'他认真看了那一页，随后把整个团队叫来一起处理，说明他愿意听意见并马上行动。'}
 ]},

 'builtin-09':{version:1,articleId:'builtin-09',generatedAt:1760000000000,source:'builtin',questions:[
  {id:'q1',type:'main',prompt:'这篇文章主要想说明什么？',options:['Designers should work late every night.','Every client request should be answered with yes.','It is fine to say no politely when your week is full.','A new project is always more important than old tasks.'],answerIndex:2,evidenceParagraph:2,explanation:'她说明自己下周才能开始，并请经理决定优先级；最后一段说“说不”并不等于不友善。'},
  {id:'q2',type:'detail',prompt:'关于新项目，她是怎么回答的？',options:['She could start on Monday but not finish that week.','She could finish it by Friday if she worked late.','She did not want to join the project at all.','She asked a colleague to take the project.'],answerIndex:0,evidenceParagraph:1,explanation:'她说“我可以周一开始，但本周做不完”，并请经理决定哪项任务更重要。'},
  {id:'q3',type:'vocab',prompt:'文中 "her week was already full" 的意思是：',options:['她已经吃饱了','她的时间已经排满了','她的办公室已经坐满了人','她这一周已经结束了'],answerIndex:1,evidenceParagraph:1,explanation:'这里的 full 指时间安排已满，所以她无法在这一周再接新任务。'}
 ]},

 'builtin-10':{version:1,articleId:'builtin-10',generatedAt:1760000000000,source:'builtin',questions:[
  {id:'q1',type:'main',prompt:'这篇文章主要告诉我们什么？',options:['Good ideas do not always come from the loudest person.','A team should meet only once a month.','Writing cards is faster than talking.','A team leader should never speak in a meeting.'],answerIndex:0,evidenceParagraph:2,explanation:'无名卡片上的建议被采纳，安静的人也有好想法；最后一句点明主旨。'},
  {id:'q2',type:'detail',prompt:'团队负责人改变了什么做法？',options:['She cancelled the weekly meeting.','She asked everyone to write ideas on cards without names.','She let each person lead the meeting in turn.','She moved the meeting to Friday.'],answerIndex:1,evidenceParagraph:1,explanation:'第二段写她让大家会前把想法写在卡片上，然后匿名念出来。'},
  {id:'q3',type:'vocab',prompt:'文中 "filled every silence" 的意思最接近：',options:['把安静的房间装满东西','每次沉默时都记笔记','让所有人都保持安静','一有沉默就马上开口，不给别人说话的机会'],answerIndex:3,evidenceParagraph:0,explanation:'fill every silence 指一出现沉默他就马上说话，把说话的机会都占满了。'}
 ]},

 'builtin-11':{version:1,articleId:'builtin-11',generatedAt:1760000000000,source:'builtin',questions:[
  {id:'q1',type:'main',prompt:'这篇文章主要讲什么？',options:['How many languages people speak today.','Why old animal stories are still told today.','Why children should go to bed early.','How to write a short story in English.'],answerIndex:1,evidenceParagraph:2,explanation:'全文从口耳相传讲到今天仍在阅读，最后一段说明这些故事仍在回答“如何与他人相处”。'},
  {id:'q2',type:'detail',prompt:'根据文章，这些古老的故事里常常发生什么？',options:['A small animal wins against a big one.','Animals work together on a farm.','People teach animals to talk.','Every story ends in a sad way.'],answerIndex:0,evidenceParagraph:1,explanation:'第二段举了乌龟胜过兔子、小老鼠帮助狮子的例子，都是小动物胜过或帮助大动物。'},
  {id:'q3',type:'vocab',prompt:'文中 "passed the same stories from parent to child" 的 "passed" 意思最接近：',options:['经过','通过考试','传递','超过'],answerIndex:2,evidenceParagraph:0,explanation:'pass sth from one person to another 表示“传递”，文中指父母把故事讲给孩子。'}
 ]},

 'builtin-12':{version:1,articleId:'builtin-12',generatedAt:1760000000000,source:'builtin',questions:[
  {id:'q1',type:'main',prompt:'这个故事主要告诉我们什么？',options:['The wind is stronger than the sun.','Winter is not a good time to travel.','Gentle ways can work better than force.','You should wear a thick coat when you walk.'],answerIndex:2,evidenceParagraph:2,explanation:'风越吹，男人把外套裹得越紧；太阳一晒，他就自己脱了外套，说明温和更有效。'},
  {id:'q2',type:'detail',prompt:'风和太阳的比赛内容是什么？',options:['Who could run to the top of the hill first.','Who could make the man take off his coat.','Who could move a big tree.','Who could make the sky turn dark.'],answerIndex:1,evidenceParagraph:1,explanation:'第二段写他们约定：谁能让那个男人脱下外套，谁就赢。'},
  {id:'q3',type:'vocab',prompt:'文中 "strength" 的意思是：',options:['长度','速度','耐心','力量'],answerIndex:3,evidenceParagraph:1,explanation:'strength 意为“力量”，文中指风和太阳要比谁的力气大。'}
 ]}
};
