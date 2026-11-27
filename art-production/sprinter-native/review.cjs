'use strict';
const review=require('../brute-native/review.cjs');

review({
  family:'sprinter',
  base:'e963caaec14bfcd328e8e3353d82c1966bf2d4dd',
  scale:[.9,1,.9],outputDir:__dirname,dest:process.argv[2],
  labels:['Live Sprinter','Sprinter reconstruction'],
  views:[['front',0,.87,1.94],['profile',90,.87,1.94],['rear',180,.87,1.94],
    ['three-quarter',32,.87,1.94],['face',10,1.56,.48,0,.025],['upper-body',27,1.31,1.04],
    ...[10,20,30].map(d=>[d+'m',0,.87,0,d])]
});
