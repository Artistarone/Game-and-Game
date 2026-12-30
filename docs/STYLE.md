# 그림 스타일

2026-12-29에 받은 참고 이미지 네 장과 영상의 **스타일**을 따릅니다. 참고 파일의 로고, 문양, 이름, 갑옷 디자인, 텍스처는 베끼지 않습니다. 이 게임의 문양은 떠오르는 해를 감싼 뿔입니다.

## 규칙

- **면으로 깎습니다.** 둥근 것도 큰 면 몇 개로 나누고, 면마다 색 하나와 넓은 붓질만 둡니다. 자잘한 무늬는 넣지 않습니다.
- **사람**은 7~7.8등신입니다. 어깨가 넓고 손과 장화가 큽니다. 얼굴은 눈썹 그림자와 그려 넣은 눈으로 읽힙니다.
- **옷과 갑옷**은 가장자리에 폭이 일정한 밝은 테를 두릅니다. 멀리서는 이 테가 모양을 알려 줍니다.
- **짐승**은 몸을 면으로 단순하게, 목과 등의 털은 뾰족한 조각으로 만듭니다.
- **땅**은 노란 기가 도는 풀빛에 갈색 얼룩이 섞이고, 잎이 갈라진 덩굴이 무리 지어 덮습니다.
- **절벽**은 크고 각진 기둥입니다. 윗면은 따뜻하고 옆면은 보랏빛입니다.
- **나무**는 큰 잎을 겹겹이 얹고, **집**은 두꺼운 나무와 갈색 널지붕, 보랏빛 회색 돌입니다.
- **물**은 남보라에 연보라 거품, **모래**는 복숭앗빛 주황입니다.
- **안개 섬**은 땅과 그늘이 보라이고, 그 위에서 빛나는 것(풀, 버섯, 수정)만 하늘색입니다. 붉은 잎과 노란 은행나무는 멀리서 길을 알려 주는 표시라 드물게 둡니다.
- **빛**은 따뜻하고 그림자는 보라입니다. 검은 그림자는 쓰지 않습니다.
- **창**은 양피지와 나무와 놋쇠, 단추는 둥글고 어둡습니다.

## 색

| 곳 | 밝은 쪽 | 어두운 쪽 |
|---|---|---|
| 풀 | `#8c9240` | `#505327` |
| 풀 사이 흙 | `#927e3e` | |
| 덩굴 | `#818e37` | |
| 절벽 | `#a68b7a` | `#7a6b70`, `#443b45` |
| 물 | `#464b81`, 거품 `#b5aad2` | `#1f1d29` |
| 모래 | `#eda56f` | `#e99863` |
| 사막 바위 | `#ba6950` | `#603b47` |
| 울타리 나무 | `#6f6339` | |
| 널지붕 | `#754d32` | `#3a3028` |
| 야자 | 잎 `#c6a145`, 줄기 `#e19468` | 잎 `#8d8539` |
| 안개 섬의 땅 | 낮 `#693ec5`, `#8455b9` | 밤 `#392da3`, `#240e95` |

화면에서 잰 색입니다. 코드의 색은 빛을 받기 전 색이라 이보다 연합니다.

## 어디를 고치나

| 고칠 것 | 파일 |
|---|---|
| 몸의 비율, 얼굴, 머리, 수염 | `src/client/figure.ts`, `body.ts` |
| 옷과 갑옷 | `src/client/gear.ts` |
| 도구와 무기 | `src/client/tools.ts` |
| 짐승의 모양, 움직임 | `src/client/creatures.ts`, `beasts.ts` |
| 싸우는 자세 | `src/client/moves.ts` |
| 일하고 놀고 앉는 자세 | `src/client/daily.ts` |
| 기술의 빛과 바닥 예고 | `src/client/bang.ts`, `fx.ts` |
| 나무, 풀, 바위 | `src/client/flora.ts`, `nodes.ts`, `decor.ts` |
| 땅과 물 색 | `src/client/ground.ts` |
| 붉은 섬, 눈 섬, 항구의 풀과 바위 | `src/client/scenery.ts`, `decor-abroad.ts` |
| 안개 섬의 나무, 그루터기, 수정, 빛나는 풀 | `src/client/glades.ts`, `decor-mist.ts` |
| 등걸아비, 여우, 해뿔, 달토끼 | `src/client/shades.ts` |
| 안개문 | `src/client/gates.ts` |
| 섬마다의 땅 색 | `src/client/soils.ts` |
| 배, 돛, 뱃머리 | `src/client/hulls.ts`, 물에 뜬 모습은 `boats.ts` |
| 섬고래 | `src/client/whale.ts` |
| 비, 눈보라, 모래바람, 번개 | `src/client/weather.ts` |
| 지도와 해도 | `src/client/map.ts` |
| 재료 그림 | `src/client/wares.ts` |
| 기술 단추의 그림 | `src/client/glyphs.ts` |
| 시간마다의 빛 | `src/client/stage.ts`의 표 |
| 집과 살림 | `src/client/houses.ts` |
| 밭과 작물, 좌판, 팻말, 물고기 | `src/client/goods.ts` |
| 마을의 자리, 집마다의 재료와 가구 | `src/sim/village.ts`의 `HOUSES`, `YARD` |
| 흙이 드러난 길과 마당 | `src/sim/terrain.ts`의 `PATHS`, `TRODDEN`, `TRAMPLED` |
| 난파선과 해변 | `src/client/beach.ts` |
| 가방 그림 | `src/client/things.ts`, `icons.ts` |
| 창의 색 | `src/style.css`의 맨 위 |
| 처음부터 화첩에 있는 그림 | `tools/starters.mjs`를 고치고 `node tools/starters.mjs`로 다시 굽기 |
| 사람이 그린 그림의 선을 곡선으로 다시 따는 법 | `src/client/trace.ts` |
| 그 그림이 천과 회벽에 얹힌 느낌 | `src/client/pictures.ts` |
| 액자, 벽화, 이젤, 깔개, 깃발 | `src/client/frames.ts`, 망토는 `person.ts`, 돛은 `hulls.ts` |
| 로고나 사진을 들여올 때 색을 줄이고, 가는 선과 본래의 색을 지키는 법 | `src/client/bring.ts` |

## 보면서 고치기

게임을 켜지 않고 하나만 찍어 볼 수 있습니다. 여러 개를 한꺼번에 돌려도 됩니다.

```
export NODE_PATH=$(npm root -g)
node tools/shot.mjs tools/look.ts out '[{"name":"beach","x":2,"z":82,"dist":15,"hour":12}]' 1600x900
node tools/shot.mjs tools/look-cast.ts out '…'    # 사람과 짐승
node tools/shot.mjs tools/look-house.ts out '…'   # 집
node tools/shot.mjs tools/look-icons.ts out '[{"name":"all"}]'
node tools/shot.mjs tools/look-art.ts out '…'    # 사람이 그린 그림이 걸린 모습
node tools/shot.mjs tools/look.ts out '[{"name":"gate","land":"red","x":-62,"z":-4,"dist":30,"hour":10}]'   # 다른 섬. red, snow, port, mist
```

무엇을 넣을 수 있는지는 각 파일의 첫머리와 `look` 함수에 있습니다.
