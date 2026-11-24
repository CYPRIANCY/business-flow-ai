-- Enforce non-negative monetary values on enquiries
ALTER TABLE "enquiries"
ADD CONSTRAINT "enquiries_estimated_value_non_negative"
CHECK ("estimated_value" IS NULL OR "estimated_value" >= 0);
