// Optional host-side test, independent of Emscripten or the Jolt build.
// c++ -O2 -std=c++17 check.cpp -o /tmp/test-garua-math && /tmp/test-garua-math
#include <algorithm>
#include <array>
#include <cassert>
#include <cstdio>
#include <random>
#define JPH_NAMESPACE_BEGIN namespace Check {
#define JPH_NAMESPACE_END }
#include "Jolt/Math/EigenValueSymmetric.h"
#include "Jolt/Math/GaussianElimination.h"

template<unsigned Rows, unsigned Cols>
struct Matrix {
    float m[Rows][Cols]{};
    auto GetRows() const { return Rows; }
    auto GetCols() const { return Cols; }
    auto operator()(unsigned r, unsigned c) const { return m[r][c]; }
    float &operator()(unsigned r, unsigned c) { return m[r][c]; }
};

std::mt19937 gen(0x70657);
float randf() { return std::uniform_real_distribution<float>(-1,1)(gen); }

template<unsigned N, unsigned RHS>
void loads() {
    Matrix<N,N> a;
    Matrix<N,RHS> loads, result;
    for (unsigned i=0; i<N; ++i) {
        for (unsigned j=0; j<N; ++j) a(i,j) = randf() + (i==j ? N+1.f : 0);
        for (unsigned k=0; k<RHS; ++k) result(i,k)=randf()*3;
    }
    std::swap(a.m[0], a.m[N-1]);
    if (N>1) a(0,0)=0;
    for (unsigned i=0; i<N; ++i) for (unsigned k=0; k<RHS; ++k)
        for (unsigned j=0; j<N; ++j) loads(i,k) += a(i,j)*result(j,k);
    assert(Check::GaussianElimination(a,loads));
    for (unsigned i=0; i<N; ++i) for (unsigned k=0; k<RHS; ++k)
        assert(std::abs(loads(i,k) - result(i,k)) < 5e-6);
}

using Tensor = Matrix<3,3>;
void inertia(const Tensor &a) {
    Tensor q;
    std::array<float,3> d{};
    assert(Check::EigenValueSymmetric(a,q,d));
    double scale = 0;
    for (unsigned i=0; i<3; ++i) for (unsigned j=0; j<3; ++j) scale += std::abs(a(i,j));
    for (unsigned i=0; i<3; ++i) for (unsigned j=0; j<3; ++j) {
        double actual=0, dot=0;
        for (unsigned k=0; k<3; ++k) {
            actual += double(q(i,k))*q(j,k)*d[k];
            dot += double(q(i,k))*q(j,k);
        }
        assert(std::abs(dot - (i==j ? 1 : 0)) < 2e-7);
        assert(std::abs(a(i,j) - actual) <= 2e-7 * scale);
    }
}

int main() {
    Tensor a,b;
    a(0,2)=a(2,0)=1;
    assert(!Check::GaussianElimination(a,b));
    a(1,1)=.5f; b(0,0)=std::numeric_limits<float>::infinity();
    assert(!Check::GaussianElimination(a,b));
    a(1,1)=0; inertia(a);
    inertia(Tensor{});
    inertia(Tensor{{{3,2,2},{2,3,2},{2,2,3}}});
    for (int i=0; i<5000; ++i) {
        const float scale=std::ldexp(1.f, i%120-60);
        for (unsigned j=0;j<3;++j) for (unsigned k=0;k<=j;++k)
            a(j,k)=a(k,j)=randf()*scale;
        inertia(a);
        loads<1,1>(); loads<3,3>(); loads<5,1>(); loads<9,4>(); loads<16,2>();
    }
    std::puts("OK: 5003 inertia tensors, 25000 coupled systems and 2 failure cases");
}
