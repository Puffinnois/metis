import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input
} from 'metis-ui'

export const Open = () => (
  <Dialog open>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Save this view</DialogTitle>
        <DialogDescription>
          The filters, columns and sort are kept under a name you choose.
        </DialogDescription>
      </DialogHeader>
      <Input defaultValue="Guards, 30+ minutes" />
      <DialogFooter>
        <Button variant="outline">Cancel</Button>
        <Button>Save view</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
)

export const WithoutCloseButton = () => (
  <Dialog open>
    <DialogContent showCloseButton={false}>
      <DialogHeader>
        <DialogTitle>Delete the NBA data?</DialogTitle>
        <DialogDescription>The next refresh downloads it again.</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="outline">Keep</Button>
        <Button variant="destructive">Delete</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
)
