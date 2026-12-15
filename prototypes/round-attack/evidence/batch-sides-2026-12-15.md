# Прогон тактик за обе стороны, 2026-12-15 (вечер)

100 раундов на тактику, `node tools/batch.js 100 ct` и `node tools/batch.js 100 t`. Правила: защита стартует на пленте и бежит на позиции с ножом, атака бежит с ножом до зоны; точность по стойке; 4 стиля защиты; бот другой стороны со случайным планом. Сырые строки JSON ниже; для защиты победа = wiped (атака перебита) + exploded.

## Игрок за атаку
```
{"name":"База: 2 лонг, 2 шорт, 1 мид, бег, без проверки, бронежилеты","win":55,"n":100,"defused":0,"exploded":3,"wiped":42,"ctAlive":150,"tKilled":400,"time":2129.8166666666734,"tAlive":100,"killall":55}
{"name":"Все 5 на Лонг","win":69,"n":100,"defused":11,"exploded":13,"wiped":18,"ctAlive":229,"tKilled":448,"time":2506.866666666652,"tAlive":52,"killall":58}
{"name":"Все 5 на Шорт","win":74,"n":100,"defused":21,"exploded":6,"wiped":20,"ctAlive":253,"tKilled":433,"time":2450.433333333322,"tAlive":67,"killall":53}
{"name":"Все 5 через Мид","win":36,"n":100,"defused":11,"exploded":3,"wiped":61,"ctAlive":95,"tKilled":295,"time":2293.9999999999973,"tAlive":205,"killall":25}
{"name":"Все шагом","win":44,"n":100,"defused":8,"exploded":2,"wiped":54,"ctAlive":106,"tKilled":349,"time":2891.2999999999643,"tAlive":151,"killall":36}
{"name":"Бег + проверка нычек","win":59,"n":100,"defused":0,"exploded":7,"wiped":34,"ctAlive":171,"tKilled":405,"time":2563.716666666649,"tAlive":95,"killall":59}
{"name":"Шаг + проверка нычек","win":61,"n":100,"defused":0,"exploded":14,"wiped":25,"ctAlive":180,"tKilled":429,"time":3281.2166666666103,"tAlive":71,"killall":61}
{"name":"Все на задании Дефьюз","win":59,"n":100,"defused":10,"exploded":0,"wiped":41,"ctAlive":154,"tKilled":391,"time":2021.9166666666795,"tAlive":109,"killall":49}
{"name":"Закуп: P250 + флешка","win":65,"n":100,"defused":1,"exploded":2,"wiped":33,"ctAlive":221,"tKilled":422,"time":2104.2500000000086,"tAlive":78,"killall":64}
{"name":"Закуп: 2 флешки + дым на вход","win":70,"n":100,"defused":2,"exploded":2,"wiped":28,"ctAlive":242,"tKilled":442,"time":2452.4833333333227,"tAlive":58,"killall":68}
{"name":"Закуп: ничего (эко, $800 копим)","win":39,"n":100,"defused":0,"exploded":6,"wiped":55,"ctAlive":107,"tKilled":364,"time":2148.6166666666727,"tAlive":136,"killall":39}
{"name":"Сплит + бег + проверка + P250 и флешка","win":48,"n":100,"defused":1,"exploded":3,"wiped":49,"ctAlive":151,"tKilled":388,"time":2483.549999999987,"tAlive":112,"killall":47}
```
## Игрок за защиту
```
{"name":"База: вокруг плента, стили вперемешку, бронежилеты","win":59,"n":100,"defused":1,"exploded":0,"wiped":59,"ctAlive":114,"tKilled":361,"time":2657.4499999999775,"tAlive":139,"killall":40}
{"name":"Все Стей","win":61,"n":100,"defused":0,"exploded":0,"wiped":61,"ctAlive":102,"tKilled":358,"time":2593.9333333333143,"tAlive":142,"killall":39}
{"name":"Все Убийство (пик первым)","win":32,"n":100,"defused":0,"exploded":0,"wiped":32,"ctAlive":202,"tKilled":428,"time":2550.3833333333164,"tAlive":72,"killall":68}
{"name":"Все Чейндж","win":58,"n":100,"defused":0,"exploded":0,"wiped":58,"ctAlive":108,"tKilled":343,"time":2523.1999999999853,"tAlive":157,"killall":42}
{"name":"Все Крыса","win":63,"n":100,"defused":0,"exploded":1,"wiped":62,"ctAlive":87,"tKilled":331,"time":2612.566666666646,"tAlive":169,"killall":37}
{"name":"Все на самом пленте (2–6 м от бомбы)","win":47,"n":100,"defused":0,"exploded":0,"wiped":47,"ctAlive":155,"tKilled":393,"time":2555.5333333333174,"tAlive":107,"killall":53}
{"name":"Встречать на подходах (туннель, шорт, лонг)","win":51,"n":100,"defused":19,"exploded":19,"wiped":32,"ctAlive":118,"tKilled":386,"time":3137.8333333332835,"tAlive":114,"killall":30}
{"name":"Стек на лонг","win":51,"n":100,"defused":3,"exploded":11,"wiped":40,"ctAlive":144,"tKilled":387,"time":2802.916666666636,"tAlive":113,"killall":46}
{"name":"Закуп: Tec-9 + флешка","win":41,"n":100,"defused":0,"exploded":3,"wiped":38,"ctAlive":153,"tKilled":410,"time":2580.3833333333164,"tAlive":90,"killall":59}
{"name":"Закуп: дым + флешка","win":33,"n":100,"defused":6,"exploded":5,"wiped":28,"ctAlive":197,"tKilled":420,"time":2743.266666666639,"tAlive":80,"killall":61}
{"name":"Закуп: ничего (эко)","win":38,"n":100,"defused":1,"exploded":1,"wiped":37,"ctAlive":179,"tKilled":408,"time":2499.2999999999865,"tAlive":92,"killall":61}
{"name":"Крысы на пленте + Убийство на подходах","win":32,"n":100,"defused":12,"exploded":7,"wiped":25,"ctAlive":182,"tKilled":416,"time":2799.8166666666343,"tAlive":84,"killall":56}
```
