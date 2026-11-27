'use strict';
const review=require('../brute-native/review.cjs');

review({
  family:'spitter',
  base:'e406c4d561d7cda86ad6e2b99496a7b10852df99',
  scale:[.88,1.05,.88],outputDir:__dirname,dest:process.argv[2],
  labels:['Original game Spitter','Spitter reconstruction'],
  views:[['front',0,.94,2.08],['profile',90,.94,2.08],['rear',180,.94,2.08],
    ['three-quarter',32,.94,2.08],['face',10,1.63,.62,0,-.025],['upper-body',27,1.35,1.24],
    ...[10,20,30].map(d=>[d+'m',0,.94,0,d])]
});
