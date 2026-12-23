"""What the skeleton pirates share. Gemini drew all nine in the slim OAPs' pose, with the same bones, sleeves and trousers,
to the pixel, on three bodies: the captain's (a trimmed coat), the bosun's (a plain coat) and the cabin boy's (a striped
shirt). Each one's joints.py gives its head, and the line where it meets its chest."""
import oap_spec

ARM = oap_spec.ARM
# The torn sleeve (neon.py paints its inside dark, where the bones went in) and the bare bones, bigger, beside the drawing
SLEEVE_BOX = (150, 285, 385, 465)
FORE_BOX = (10, 330, 230, 462)
SLEEVE_HOLE = [(168, 361), (186, 355), (198, 362), (204, 365), (201, 376), (205, 382), (215, 393), (207, 404), (204, 420), (197, 444), (187, 430), (180, 418), (173, 418), (169, 404), (166, 380)]
sleeve = oap_spec.beside(864, SLEEVE_BOX)
_second = 864 + round((SLEEVE_BOX[2] - SLEEVE_BOX[0]) * ARM)
fore = oap_spec.beside(_second, FORE_BOX)
CHEST_LEFT = _second + round((FORE_BOX[2] - FORE_BOX[0]) * ARM)
ARMS = {
    'UpperArm': {'poly': [sleeve(p) for p in ((166, 342), (200, 332), (262, 320), (330, 288), (382, 288), (382, 416), (300, 420), (240, 434), (208, 446), (198, 462), (190, 448), (166, 436))], 'a': sleeve((316, 361)), 'b': sleeve((200, 392)), 'ra': round(52 * ARM), 'mirror': True},
    # (its elbow has no round end: the two bones come out of the sleeve)
    'Forearm': {'poly': [fore(p) for p in ((12, 340), (110, 356), (122, 358), (160, 360), (198, 358), (206, 366), (203, 380), (218, 392), (208, 408), (160, 409), (126, 416), (112, 436), (95, 450), (12, 456))], 'a': fore((200, 392)), 'b': fore((80, 403)), 'mirror': True, 'smooth': 3},
}
COAT = [(552, 304), (572, 330), (560, 370), (550, 412), (546, 460), (556, 500), (542, 524), (544, 556), (560, 580), (592, 652), (586, 664), (578, 658), (572, 668), (564, 688), (552, 664), (540, 654), (520, 668), (490, 684), (445, 690), (400, 684), (374, 666), (359, 703), (332, 688), (336, 664), (322, 660), (310, 678), (298, 678), (290, 662), (270, 660),
        (300, 600), (316, 566), (330, 550), (332, 522), (318, 498), (326, 464), (318, 412), (314, 350), (320, 316), (326, 294), (370, 292), (396, 276)]
COAT_SEAT = ((546, 650), (546, 712), (372, 712), (376, 664), (445, 676), (520, 660))
TRIMMED = [(552, 302), (578, 330), (566, 370), (562, 416), (556, 460), (566, 502), (546, 524), (546, 556), (562, 572), (580, 602), (572, 618), (564, 614), (566, 626), (544, 642), (540, 654), (520, 668), (490, 684), (445, 690), (400, 684), (376, 666), (378, 652), (356, 644), (350, 626), (342, 636), (320, 628), (318, 614), (308, 620), (294, 602),
           (316, 566), (330, 550), (332, 522), (314, 498), (326, 464), (316, 418), (312, 350), (312, 298), (330, 292), (376, 290), (398, 268)]
TRIMMED_SEAT = ((546, 648), (546, 712), (370, 712), (376, 658), (445, 676), (520, 660))
SHIRT = [(552, 310), (572, 330), (556, 370), (546, 412), (540, 460), (532, 500), (542, 535), (536, 560), (548, 590), (562, 616), (548, 642), (520, 668), (490, 684), (445, 690), (400, 684), (368, 668), (340, 642), (322, 616), (334, 580), (346, 556), (340, 520), (350, 480), (334, 412), (314, 350), (324, 312), (345, 300), (392, 300), (420, 300), (421, 282)]


def spec(neck_line, head, body):
    """`body`: COAT, TRIMMED or SHIRT"""
    more = dict(joins={'Thigh': 47}, legs=ARMS, up=10, top_shoulder_over=round(65 * ARM))
    if body is SHIRT:
        return oap_spec.spec(neck_line, head, body, **more)
    return oap_spec.spec(neck_line, head, body, seat=COAT_SEAT if body is COAT else TRIMMED_SEAT, side_seat=None, **more)
