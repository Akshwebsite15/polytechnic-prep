
CREATE POLICY "student uploads public read"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'student-uploads');

CREATE POLICY "student uploads public insert"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'student-uploads');
