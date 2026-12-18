"""Rebuilds assets/NotoSansSC-Bold-common.ttf, the font the link-preview images are drawn with.

    pip install fonttools
    python scripts/subset-font.py path/to/NotoSansSC[wght].ttf   # from github.com/google/fonts, ofl/notosanssc

The preview renderer cannot use a variable font and a full CJK font is 17 MB, so this pins the
bold weight and keeps ASCII, common punctuation and the 3,755 characters of GB2312 level 1.
Preview text must stay inside that set; test/og.test.ts checks the copy we write ourselves.
"""
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

hanzi = []
for hi in range(0xB0, 0xD8):
    for lo in range(0xA1, 0xFF):
        try:
            hanzi.append(bytes([hi, lo]).decode('gb2312'))
        except UnicodeDecodeError:
            pass
text = ''.join(hanzi) + ''.join(chr(c) for c in range(0x20, 0x7F)) + '·，。？！：；、（）《》“”‘’—…￥×％'

font = instancer.instantiateVariableFont(TTFont(sys.argv[1]), {'wght': 700})
options = subset.Options()
options.layout_features = ['kern']
options.name_IDs = [1, 2, 4, 6]
options.notdef_outline = True
options.hinting = False
subsetter = subset.Subsetter(options)
subsetter.populate(text=text)
subsetter.subset(font)
font.save('assets/NotoSansSC-Bold-common.ttf')
