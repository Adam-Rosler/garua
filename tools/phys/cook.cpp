// Shape cooker for workers and offline tools: builds Jolt shapes and returns their binary state, which the main thread restores with one memcpy (g_restore in garua.cpp).
#include <Jolt/Jolt.h>
#include <Jolt/RegisterTypes.h>
#include <Jolt/Core/Factory.h>
#include <Jolt/Core/StreamOut.h>
#include <Jolt/Core/StreamUtils.h>
#include <Jolt/Physics/Collision/Shape/BoxShape.h>
#include <Jolt/Physics/Collision/Shape/SphereShape.h>
#include <Jolt/Physics/Collision/Shape/CapsuleShape.h>
#include <Jolt/Physics/Collision/Shape/TaperedCapsuleShape.h>
#include <Jolt/Physics/Collision/Shape/CylinderShape.h>
#include <Jolt/Physics/Collision/Shape/ConvexHullShape.h>
#include <Jolt/Physics/Collision/Shape/StaticCompoundShape.h>
#include <Jolt/Physics/Collision/Shape/RotatedTranslatedShape.h>
#include <Jolt/Physics/Collision/Shape/OffsetCenterOfMassShape.h>
#include <Jolt/Physics/Collision/Shape/ScaledShape.h>
#include <Jolt/Physics/Collision/Shape/MeshShape.h>
#include <Jolt/Physics/Collision/Shape/EmptyShape.h>
#include <emscripten.h>
#include <malloc.h>
#include <cstring>
using namespace JPH;
#define API extern "C" EMSCRIPTEN_KEEPALIVE
static inline Vec3 V(const float *p) { return Vec3(p[0], p[1], p[2]); }
static inline Quat Q(const float *p) { Quat q(p[0], p[1], p[2], p[3]); const float l = q.LengthSq(); return l > 1e-12f ? q / sqrtf(l) : Quat::sIdentity(); }
struct MemOut final : StreamOut { Array<uint8> d; void WriteBytes(const void *p, size_t n) override { const size_t o = d.size(); d.resize(o + n); memcpy(d.data() + o, p, n); } bool IsFailed() const override { return false; } };
static MemOut gOut;
static uint finish(const Shape *s) { gOut.d.clear(); Shape::ShapeToIDMap sm; Shape::MaterialToIDMap mm; s->SaveWithChildren(gOut, sm, mm); return uint(gOut.d.size()); }
API void c_init() { if (Factory::sInstance) return; Factory::sInstance = new Factory(); RegisterTypes(); }
API void *c_malloc(uint n) { return malloc(n); }
API void c_free(void *p) { free(p); }
API const uint8 *c_out() { return gOut.d.data(); }
/// triangle mesh; surf = one byte per triangle or null; quality 1 = best run time tree, 0 = fast build. returns the size of the binary state (0 = nothing solid in it)
API uint c_mesh(const float *pos, uint nv, const uint32 *idx, uint nt, const uint8 *surf, int quality)
{
	MeshShapeSettings s; s.mTriangleVertices.resize(nv); memcpy(s.mTriangleVertices.data(), pos, nv * 12); s.mIndexedTriangles.reserve(nt);
	for (uint i = 0; i < nt; ++i) { const uint32 a = idx[i * 3], b = idx[i * 3 + 1], c = idx[i * 3 + 2]; if (a < nv && b < nv && c < nv) s.mIndexedTriangles.push_back(IndexedTriangle(a, b, c, 0, i | (surf ? uint32(surf[i]) << 24 : 0))); }
	s.mPerTriangleUserData = true; s.mMaxTrianglesPerLeaf = 6; s.mBuildQuality = quality ? MeshShapeSettings::EBuildQuality::FavorRuntimePerformance : MeshShapeSettings::EBuildQuality::FavorBuildSpeed; s.Sanitize(); if (s.mIndexedTriangles.empty()) return 0;
	const auto r = s.Create(); return r.IsValid() ? finish(r.Get()) : 0;
}
// same shape programs as garua.cpp
enum { S_BOX = 1, S_SPHERE, S_CAPSULE, S_CYLINDER, S_HULL, S_COMPOUND, S_REF, S_TAPER, S_COM, S_SCALED, S_EMPTY };
static ShapeRefC boxAround(const float *p, uint n) { Vec3 a = Vec3::sReplicate(1e9f), b = -a; for (uint i = 0; i < n; ++i) { a = Vec3::sMin(a, V(p + i * 3)); b = Vec3::sMax(b, V(p + i * 3)); } const Vec3 h = Vec3::sMax((b - a) * 0.5f, Vec3::sReplicate(0.004f)); return new RotatedTranslatedShape((a + b) * 0.5f, Quat::sIdentity(), new BoxShape(h, min(0.02f, h.ReduceMin() * 0.3f))); }
static ShapeRefC build(const float *&p)
{
	const int op = int(*p++); switch (op)
	{
	case S_BOX: { const Vec3 h = Vec3::sMax(V(p), Vec3::sReplicate(0.004f)); p += 3; return new BoxShape(h, min(0.03f, h.ReduceMin() * 0.3f)); }
	case S_SPHERE: { const float r = max(0.004f, *p++); return new SphereShape(r); }
	case S_CAPSULE: { const float h = p[0], r = max(0.004f, p[1]); p += 2; if (h < 0.001f) return new SphereShape(r); return new CapsuleShape(h, r); }
	case S_CYLINDER: { const float h = max(0.004f, p[0]), r = max(0.004f, p[1]); p += 2; return new CylinderShape(h, r, min(0.03f, min(h, r) * 0.3f)); }
	case S_TAPER: { const float h = p[0], r1 = p[1], r2 = p[2]; p += 3; const auto r = TaperedCapsuleShapeSettings(max(h, 0.001f), r1, r2).Create(); if (r.IsValid()) return r.Get(); return new CapsuleShape(max(h, 0.001f), max(r1, r2)); }
	case S_HULL: { const uint n = uint(*p++); const float *q = p; p += n * 3; Array<Vec3> pts; for (uint i = 0; i < n; ++i) pts.push_back(V(q + i * 3)); const auto r = ConvexHullShapeSettings(pts, 0.012f).Create(); if (r.IsValid()) return r.Get(); return n ? boxAround(q, n) : ShapeRefC(new SphereShape(0.01f)); }
	case S_COMPOUND:
	{
		const uint n = uint(*p++); StaticCompoundShapeSettings s; for (uint i = 0; i < n; ++i) { const uint8 surf = uint8(p[0]); const Vec3 t = V(p + 1); const Quat q = Q(p + 4); p += 8; ShapeRefC c = build(p); s.AddShape(t, q, c, i | (uint32(surf) << 24)); }
		const auto r = s.Create(); return r.IsValid() ? r.Get() : ShapeRefC(new EmptyShape());
	}
	case S_COM: { const Vec3 o = V(p); p += 3; ShapeRefC c = build(p); return new OffsetCenterOfMassShape(c, o); }
	case S_SCALED: { const Vec3 k = V(p); p += 3; ShapeRefC c = build(p); const auto r = c->ScaleShape(k); return r.IsValid() ? r.Get() : c; }
	default: return new EmptyShape();
	}
}
API uint c_shape(const float *prog) { const float *p = prog; ShapeRefC s = build(p); return finish(s); }
