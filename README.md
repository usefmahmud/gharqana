# غرقانة — Gharqana

خريطة جماعية لحالة الشوارع وقت المطر في مصر. أي حد يبلّغ بضغطة: **سالك / مياه متجمعة / غرقان** — والبلاغات بتتجمع على خريطة واحدة بمحافظة/منطقة تقريبية.

![واجهة غرقانة](docs/preview/home.png)

> اللقطات ببيانات تجريبية للعرض — قاعدة البيانات بتبدأ فاضية.

![الخريطة](docs/preview/map.png)

## التشغيل

```bash
cd gharqana
~/.hermes/tools/py3/bin/python -m pip install -r api/requirements.txt
GHARQANA_HOST=127.0.0.1 GHARQANA_PORT=8791 ~/.hermes/tools/py3/bin/python api/main.py
```

افتح `http://127.0.0.1:8791/`.

لو هتستخدم «بلّغ عن موقعي» من موبايل حقيقي، محتاج **HTTPS**:
```bash
GHARQANA_TLS_CERT=/path/cert.pem GHARQANA_TLS_KEY=/path/key.pem \
GHARQANA_HOST=0.0.0.0 GHARQANA_PORT=8791 ~/.hermes/tools/py3/bin/python api/main.py
```

## الاختبارات

```bash
~/.hermes/tools/py3/bin/python -m pytest -q api/test_api.py
```

## الـAPI

| Method | Path | الوصف |
|---|---|---|
| GET | `/api/health` | فحص الخدمة |
| GET | `/api/meta` | المحافظات + الحالات |
| POST | `/api/reports` | بلاغ حالة شارع |
| GET | `/api/stats?hours=12` | إجماليات، خريطة، آخر البلاغات |

مثال:

```bash
curl -X POST http://127.0.0.1:8791/api/reports \
  -H 'Content-Type: application/json' \
  -d '{"lat":30.0444,"lon":31.2357,"status":"water","source":"map"}'
```

## الفكرة

- **بلاغ بضغطة:** اختار الحالة + مكان (موقعك أو من الخريطة) + ملاحظة اختيارية.
- **آخر حالة تفوز:** لو نفس المكان فيه بلاغ قديم «غرقان» وجديد «سالك»، اللي يظهر هو الأحدث.
- **فلاتر زمنية:** ٣/٦/١٢/٢٤ ساعة — لأن المطر بيكفّ والشوارع بتنشف.
- **بدون صور:** أسرع وأخف وأقل مخاطر خصوصية في الـMVP.

## Roadmap

- [ ] نشر عام HTTPS + دومين
- [ ] Rate limiting + anti-spam
- [ ] تأكيدات من مستخدمين قريبين («لسه غرقان؟»)
- [ ] صور اختيارية مضغوطة + moderation
- [ ] PWA + إشعارات أمطار
- [ ] ربط اختياري ببيانات الطقس/الأمطار الرسمية
- [ ] اختبارات E2E
- [ ] تصدير البيانات CSV/JSON

## الخصوصية

إحداثيات + حالة + وقت + ملاحظة اختيارية. مفيش IP/User-Agent/حسابات/صور. تفاصيل في [docs/privacy.md](docs/privacy.md).

## الترخيص

MIT — شوف [LICENSE](LICENSE).
