#!/bin/sh
# grid.sh out.jpg a b c d e f  -> planche 3x2
out=$1; shift; cd /tmp/shots
ffmpeg -loglevel error -y -i $1.jpg -i $2.jpg -i $3.jpg -i $4.jpg -i $5.jpg -i $6.jpg -filter_complex "[0][1][2]hstack=3[a];[3][4][5]hstack=3[b];[a][b]vstack,scale=1920:-1" $out
