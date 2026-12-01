# Multi-view reference prompts / 多视角参考图提示词

Goal: three images an image-to-3D model can agree on. Same thing, same style, same scale; only the
camera changes. This is the character-turnaround method: write the description once, reuse it word
for word, change only the view line.
目标：三张能互相对得上的图。描述写一次，每张原样复用，只改视角那一行。

## 1. Fixed description (write once) / 固定描述
```
SUBJECT: <what it is, 1 line>  e.g. "a brass-and-glass ship lantern with a wire handle"
SHAPE: <3–5 key forms, top to bottom>  e.g. "ring handle, domed cap, glass cylinder, square base"
MATERIALS: <per part>  e.g. "aged brass, clear glass with soot, black iron base"
COLOURS: <hex or names, max 4>
SIZE CUE: <real height>  e.g. "35 cm tall"
STYLE: <one line, never changes>  e.g. "stylised PBR game asset, clean shapes, no text or logos"
```

## 2. View lines / 视角
- Front: `orthographic front view, camera at mid height, object centred, full object in frame`
- Side: `orthographic right side view, same scale and height as the front view`
- Back: `orthographic back view, same scale and height as the front view`
- Optional 3/4: `three-quarter view from front-left, slightly above` (good single image for providers that take one)

## 3. Constant suffix / 固定后缀
```
plain light-grey background, even soft studio light, no cast shadow, no motion blur,
neutral pose (A-pose for characters, arms 30° from body), nothing cropped, one object only
```

## 4. Full template / 完整模板
```
<fixed description>. <view line>. <constant suffix>.
```
Generate the front view first, then feed it back as an image reference for side and back if your
image model supports references. Reject sets where details move between views (a strap on the
left in front view but on the right in back view).
先出正面，再把正面图作为参考生成侧面和背面。各视角细节对不上的整组重来。

## 5. Characters / 角色
Add `T-shaped or A-shaped pose, hands open, hair and cloth not covering the body outline`. Loose
capes, long hair and thin weapons are where image-to-3D fails most often. Generate the weapon as a
separate prop.
角色加上「A 字姿势、手张开、头发和衣服不遮住轮廓」。披风、长发、细长武器最容易出错，武器单独做成道具。

## 6. Which image to send / 发哪张图
Providers differ: some take one image, some take several views. Check the current docs of the one
you use (`providers.md`). With single-image input, send the front or 3/4 view and keep the other
views for checking the result.
有的服务只收一张图，有的收多张；只收一张时发正面或 3/4 视角，其他视角用来检查结果。
