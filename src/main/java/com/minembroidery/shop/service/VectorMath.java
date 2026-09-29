package com.minembroidery.shop.service;

public final class VectorMath {
    private VectorMath() {}

    public static boolean isValid(double[] vector) {
        if (vector == null || vector.length == 0) return false;
        double norm = 0;
        for (double value : vector) {
            if (!Double.isFinite(value)) return false;
            norm += value * value;
        }
        return Double.isFinite(norm) && norm > 0;
    }

    public static double cosine(double[] left, double[] right) {
        if (!isValid(left) || !isValid(right) || left.length != right.length) return Double.NaN;
        double dot = 0, leftNorm = 0, rightNorm = 0;
        for (int i = 0; i < left.length; i++) {
            dot += left[i] * right[i];
            leftNorm += left[i] * left[i];
            rightNorm += right[i] * right[i];
        }
        double denominator = Math.sqrt(leftNorm) * Math.sqrt(rightNorm);
        if (!Double.isFinite(dot) || !Double.isFinite(denominator) || denominator == 0) return Double.NaN;
        return Math.max(-1, Math.min(1, dot / denominator));
    }

    public static double normalizedCosine(double[] left, double[] right) {
        double cosine = cosine(left, right);
        return Double.isFinite(cosine) ? Math.max(0, Math.min(1, (cosine + 1.0) / 2.0)) : Double.NaN;
    }
}
